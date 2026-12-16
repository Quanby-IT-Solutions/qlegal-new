"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import type {
	AdminIdentityAudit,
	AdminManualDeclineReason,
	AdminNotifyIdentityAuditResult,
	AdminSyncIdentityAuditResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import {
	useAdminIdentityAuditsQuery,
	useNotifyIdentityAuditMutation,
	useSyncIdentityAuditMutation,
} from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import { AdminIdentityApproveDialog } from "./admin-identity-approve-dialog"

const PAGE_SIZE = 10

const STATUS_BADGE: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	approved: "default",
	manually_approved: "default",
	pending: "secondary",
	in_progress: "secondary",
	not_started: "outline",
	needs_review: "secondary",
	rejected: "destructive",
	manually_declined: "destructive",
	expired: "outline",
}

const STATUS_FILTERS = [
	"all",
	"needs_review",
	"in_progress",
	"pending",
	"approved",
	"manually_approved",
	"rejected",
	"manually_declined",
	"expired",
	"not_started",
] as const

type StatusFilter = (typeof STATUS_FILTERS)[number]
type QueueFilter = "waiting" | "missing_images" | "all"

const QUEUE_STATUS_OPTIONS: Record<Exclude<QueueFilter, "all">, readonly StatusFilter[]> = {
	waiting: ["all", "needs_review", "in_progress", "pending"],
	missing_images: ["all", "approved", "manually_approved"],
}

function inQueue(entry: AdminIdentityAudit, queue: QueueFilter): boolean {
	// Orphan HV IDs are already dropped by the API; keep this guard for cached responses.
	if (entry.hvRecordMissing) return false
	if (queue === "waiting") return waitingOnKycReview(entry.status) || entry.hvDecisionReady
	if (queue === "missing_images") return entry.kycArtifactsMissing
	return true
}

function formatStatus(status: string): string {
	return status.replaceAll("_", " ")
}

function formatDate(value: string | null): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

function formatShortDate(value: string): string {
	return new Date(value).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function waitingOnKycReview(status: AdminIdentityAudit["status"]): boolean {
	return status === "needs_review" || status === "pending" || status === "in_progress"
}

function canSyncFromHyperverge(entry: AdminIdentityAudit): boolean {
	if (entry.hvRecordMissing) return false
	const inProgressWithTransaction =
		entry.status === "in_progress" && Boolean(entry.hvTransactionId?.trim())
	return (
		entry.status === "needs_review" ||
		inProgressWithTransaction ||
		entry.hvDecisionReady ||
		entry.kycArtifactsMissing
	)
}

function manualIdHref(entry: AdminIdentityAudit): string {
	return `/admin/users?search=${encodeURIComponent(entry.userEmail)}`
}

function announceSyncResult(entry: AdminIdentityAudit, outcome: AdminSyncIdentityAuditResult) {
	if (outcome.result === "needs_decline_reason") {
		return
	}
	if (outcome.result === "artifacts_synced") {
		toast.success(`${entry.userName}: ID images and details saved from HyperVerge`)
	} else if (outcome.result === "artifacts_unavailable") {
		toast.info("HyperVerge has no ID images for this KYC.")
	} else if (outcome.result === "applied") {
		toast.success(
			`${entry.userName}: ${formatStatus(outcome.status ?? "decision")} applied from HyperVerge`
		)
	} else if (outcome.result === "still_review") {
		toast.info("Still under review in HyperVerge. Approve or decline it there, then sync again.")
	} else {
		toast.error(
			"HyperVerge has no record of this KYC ID. Upload a manual ID for this user (or ask them to redo KYC)."
		)
	}
}

function announceNotifyResult(entry: AdminIdentityAudit, outcome: AdminNotifyIdentityAuditResult) {
	const again = outcome.outreachEmailCount > 1 ? " again" : ""
	toast.success(`Support email sent${again} to ${entry.userName} (${outcome.email})`)
}

function matchesSearch(entry: AdminIdentityAudit, query: string): boolean {
	if (!query) return true
	return [entry.userName, entry.userEmail, entry.hvTransactionId ?? "", entry.documentType]
		.join(" ")
		.toLowerCase()
		.includes(query)
}

export function AdminIdentityAuditContent() {
	const auditsQ = useAdminIdentityAuditsQuery()
	const audits = (auditsQ.data ?? []) as AdminIdentityAudit[]
	const profileQ = useAuthProfileMeQuery()
	const isSuperAdmin = profileQ.data?.role === "super_admin"
	const canEmailOutreach =
		profileQ.data?.role === "admin" || profileQ.data?.role === "super_admin"
	const syncAudit = useSyncIdentityAuditMutation()
	const notifyAudit = useNotifyIdentityAuditMutation()
	const syncingId = syncAudit.isPending ? syncAudit.variables?.id : undefined
	const notifyingId = notifyAudit.isPending ? notifyAudit.variables?.id : undefined
	const [queue, setQueue] = React.useState<QueueFilter>("waiting")
	const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all")
	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [page, setPage] = React.useState(0)
	const [declinePrompt, setDeclinePrompt] = React.useState<AdminIdentityAudit | null>(null)
	const [declineReason, setDeclineReason] = React.useState<AdminManualDeclineReason | "">("")
	const [approvePrompt, setApprovePrompt] = React.useState<AdminIdentityAudit | null>(null)

	const searchQuery = deferredSearch.trim().toLowerCase()

	const filtered = React.useMemo(() => {
		return audits.filter(entry => {
			if (!inQueue(entry, queue)) return false
			if (statusFilter !== "all" && entry.status !== statusFilter) return false
			return matchesSearch(entry, searchQuery)
		})
	}, [audits, queue, statusFilter, searchQuery])

	const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
	const safePage = Math.min(page, pageCount - 1)
	const pageOffset = safePage * PAGE_SIZE
	const visible = filtered.slice(pageOffset, pageOffset + PAGE_SIZE)
	const rangeStart = filtered.length > 0 ? pageOffset + 1 : 0
	const rangeEnd = Math.min(pageOffset + visible.length, filtered.length)

	React.useEffect(() => {
		setPage(0)
	}, [queue, statusFilter, searchQuery])

	const statusOptions = queue === "all" ? STATUS_FILTERS : QUEUE_STATUS_OPTIONS[queue]

	React.useEffect(() => {
		if (!statusOptions.includes(statusFilter)) setStatusFilter("all")
	}, [statusOptions, statusFilter])

	const missingImagesCount = React.useMemo(
		() => audits.filter(entry => entry.kycArtifactsMissing).length,
		[audits]
	)

	React.useEffect(() => {
		if (page !== safePage) setPage(safePage)
	}, [page, safePage])

	const runSync = (
		entry: AdminIdentityAudit,
		manualDeclineReason?: AdminManualDeclineReason
	) => {
		syncAudit.mutate(
			{ id: entry.id, ...(manualDeclineReason ? { manualDeclineReason } : {}) },
			{
				onSuccess: outcome => {
					if (outcome.result === "needs_decline_reason") {
						setDeclineReason("")
						setDeclinePrompt(entry)
						return
					}
					setDeclinePrompt(null)
					setDeclineReason("")
					announceSyncResult(entry, outcome)
				},
				onError: err =>
					toast.error(err instanceof Error ? err.message : "Could not sync from HyperVerge"),
			}
		)
	}

	const handleSync = (entry: AdminIdentityAudit) => {
		if (entry.status === "manually_declined") {
			setDeclineReason("")
			setDeclinePrompt(entry)
			return
		}
		runSync(entry)
	}

	const handleConfirmDeclineReason = () => {
		if (!declinePrompt || !declineReason) {
			toast.error("Choose whether this is a face duplicate or another decline.")
			return
		}
		runSync(declinePrompt, declineReason)
	}

	const handleNotify = (entry: AdminIdentityAudit) => {
		notifyAudit.mutate(
			{ id: entry.id },
			{
				onSuccess: outcome => announceNotifyResult(entry, outcome),
				onError: err =>
					toast.error(err instanceof Error ? err.message : "Could not send support email"),
			}
		)
	}

	const columnCount = 7 + (canEmailOutreach ? 1 : 0) + (isSuperAdmin ? 1 : 0)

	return (
		<Card>
			<CardHeader className="gap-4">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div className="space-y-1.5">
						<CardTitle>KYC</CardTitle>
						<CardDescription>
							Review pending KYC cases. Status updates after verification is recorded.
						</CardDescription>
					</div>
					<Tabs value={queue} onValueChange={value => setQueue(value as QueueFilter)}>
						<TabsList>
							<TabsTrigger value="waiting">Awaiting review</TabsTrigger>
							<TabsTrigger value="missing_images">
								Missing ID images{missingImagesCount > 0 ? ` (${missingImagesCount})` : ""}
							</TabsTrigger>
							<TabsTrigger value="all">All</TabsTrigger>
						</TabsList>
					</Tabs>
				</div>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
					<Input
						placeholder="Search name, email, or KYC ID…"
						value={search}
						onChange={e => setSearch(e.target.value)}
						className="max-w-sm"
					/>
					<Select
						value={statusFilter}
						onValueChange={value => setStatusFilter(value as StatusFilter)}
					>
						<SelectTrigger className="w-full sm:w-48">
							<SelectValue>
								{statusFilter === "all" ? "All statuses" : formatStatus(statusFilter)}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{statusOptions.map(status => (
								<SelectItem key={status} value={status}>
									{status === "all" ? "All statuses" : formatStatus(status)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent className="space-y-4">
				{auditsQ.isLoading ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : auditsQ.isError ? (
					<p className="text-destructive text-sm">Could not load KYC records.</p>
				) : (
					<>
						<div className="overflow-x-auto">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>User</TableHead>
										<TableHead>Email</TableHead>
										<TableHead>KYC ID</TableHead>
										<TableHead>Document</TableHead>
										<TableHead>Status</TableHead>
										<TableHead>Submitted</TableHead>
										<TableHead>Reviewed</TableHead>
										{canEmailOutreach ? <TableHead className="min-w-[12rem]">Outreach</TableHead> : null}
										{isSuperAdmin ? <TableHead className="text-right">Actions</TableHead> : null}
									</TableRow>
								</TableHeader>
								<TableBody>
									{visible.length === 0 ? (
										<TableRow>
											<TableCell
												colSpan={columnCount}
												className="text-muted-foreground py-8 text-center"
											>
												{searchQuery || statusFilter !== "all"
													? "No KYC records match the current filters."
													: queue === "waiting"
														? "No KYC cases awaiting review."
														: queue === "missing_images"
															? "Every approved KYC has its ID images saved."
															: "No KYC records match the current filters."}
											</TableCell>
										</TableRow>
									) : (
										visible.map(entry => {
											const alreadyEmailed = Boolean(entry.outreachEmailedAt)
											return (
												<TableRow key={entry.id}>
													<TableCell className="font-medium">{entry.userName}</TableCell>
													<TableCell className="text-muted-foreground text-sm">
														{entry.userEmail}
													</TableCell>
													<TableCell className="font-mono text-xs">
														{entry.hvTransactionId ?? "—"}
													</TableCell>
													<TableCell className="text-sm">{entry.documentType}</TableCell>
													<TableCell>
														<div className="flex flex-wrap items-center gap-1.5">
															<Badge variant={STATUS_BADGE[entry.status] ?? "outline"}>
																{formatStatus(entry.status)}
															</Badge>
															{entry.hvDecisionReady ? (
																<Badge variant="outline">Decision ready</Badge>
															) : null}
															{entry.kycArtifactsMissing ? (
																<Badge variant="outline">No ID images</Badge>
															) : null}
															{entry.hvRecordMissing ? (
																<Badge variant="outline">HV record gone</Badge>
															) : null}
														</div>
													</TableCell>
													<TableCell className="text-muted-foreground text-sm">
														{formatDate(entry.submittedAt)}
													</TableCell>
													<TableCell className="text-muted-foreground text-sm">
														{formatDate(entry.reviewedAt)}
													</TableCell>
													{canEmailOutreach ? (
														<TableCell>
															<div className="flex flex-col items-start gap-2">
																{alreadyEmailed && entry.outreachEmailedAt ? (
																	<div className="space-y-0.5">
																		<Badge variant="secondary" className="font-normal">
																			Emailed
																			{entry.outreachEmailCount > 1
																				? ` · ${entry.outreachEmailCount}×`
																				: ""}
																		</Badge>
																		<p className="text-muted-foreground text-xs">
																			Last sent {formatShortDate(entry.outreachEmailedAt)}
																		</p>
																	</div>
																) : (
																	<p className="text-muted-foreground text-xs">Not emailed yet</p>
																)}
																<Button
																	type="button"
																	size="sm"
																	variant={alreadyEmailed ? "ghost" : "outline"}
																	disabled={notifyAudit.isPending}
																	onClick={() => handleNotify(entry)}
																	title={`Email ${entry.userEmail} about incomplete KYC`}
																>
																	{notifyingId === entry.id
																		? "Sending…"
																		: alreadyEmailed
																			? "Email again"
																			: "Email support help"}
																</Button>
															</div>
														</TableCell>
													) : null}
													{isSuperAdmin ? (
														<TableCell className="text-right">
															{entry.hvRecordMissing ? (
																<Link
																	href={manualIdHref(entry)}
																	title={`Upload manual ID for ${entry.userEmail}`}
																	className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
																>
																	Upload manual ID
																</Link>
															) : canSyncFromHyperverge(entry) ? (
																<Button
																	type="button"
																	size="sm"
																	variant={entry.hvDecisionReady ? "default" : "outline"}
																	disabled={syncAudit.isPending}
																	onClick={() => handleSync(entry)}
																>
																	{syncingId === entry.id
																		? "Syncing…"
																		: entry.kycArtifactsMissing
																			? "Fetch ID images"
																			: "Sync from HyperVerge"}
																</Button>
															) : entry.adminApprovable ? (
																<Button
																	type="button"
																	size="sm"
																	variant="outline"
																	onClick={() => setApprovePrompt(entry)}
																	title={`Approve ${entry.userEmail}'s declined KYC`}
																>
																	Approve
																</Button>
															) : (
																<span className="text-muted-foreground text-xs">—</span>
															)}
														</TableCell>
													) : null}
												</TableRow>
											)
										})
									)}
								</TableBody>
							</Table>
						</div>
						{filtered.length > 0 ? (
							<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
								<p className="text-muted-foreground text-xs">
									Showing {rangeStart}–{rangeEnd} of {filtered.length}
								</p>
								<div className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={safePage === 0}
										onClick={() => setPage(current => Math.max(0, current - 1))}
									>
										Previous
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={pageOffset + PAGE_SIZE >= filtered.length}
										onClick={() => setPage(current => current + 1)}
									>
										Next
									</Button>
								</div>
							</div>
						) : null}
					</>
				)}
			</CardContent>

			<Dialog
				open={declinePrompt !== null}
				onOpenChange={open => {
					if (!open) {
						setDeclinePrompt(null)
						setDeclineReason("")
					}
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Why was this KYC declined?</DialogTitle>
						<DialogDescription>
							{declinePrompt
								? `HyperVerge marked ${declinePrompt.userName}'s verification as manually declined. Choose how it should appear for the user.`
								: "Choose how this decline should appear for the user."}
						</DialogDescription>
					</DialogHeader>
					<RadioGroup
						value={declineReason}
						onValueChange={value => setDeclineReason(value as AdminManualDeclineReason)}
						className="gap-3"
					>
						<label className="hover:bg-muted/50 flex cursor-pointer items-start gap-3 rounded-md border p-3">
							<RadioGroupItem value="face_dedupe" className="mt-0.5" />
							<span className="space-y-1">
								<Label className="font-medium">Face duplicate</Label>
								<p className="text-muted-foreground text-sm">
									Tell the user to sign in with their existing verified account.
								</p>
							</span>
						</label>
						<label className="hover:bg-muted/50 flex cursor-pointer items-start gap-3 rounded-md border p-3">
							<RadioGroupItem value="plain_decline" className="mt-0.5" />
							<span className="space-y-1">
								<Label className="font-medium">Other decline</Label>
								<p className="text-muted-foreground text-sm">
									Normal KYC failure — the user can try verification again.
								</p>
							</span>
						</label>
					</RadioGroup>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								setDeclinePrompt(null)
								setDeclineReason("")
							}}
							disabled={syncAudit.isPending}
						>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={handleConfirmDeclineReason}
							disabled={!declineReason || syncAudit.isPending}
						>
							{syncAudit.isPending ? "Applying…" : "Apply decline"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			{isSuperAdmin ? (
				<AdminIdentityApproveDialog entry={approvePrompt} onClose={() => setApprovePrompt(null)} />
			) : null}
		</Card>
	)
}
