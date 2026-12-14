"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	PostpaidWaiveRequestStatusEnum,
	type AdminListPostpaidWaiveRequestsInput,
	type AdminListPostpaidWaiveRequestsResult,
	type AdminPostpaidWaiveRequest,
	type PostpaidWaiveRequest,
	type PostpaidWaiveRequestStatus,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
import { buildCalendarMonthKeys } from "@/core/lib/calendar-month-options"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpcClient } from "@/services/orpc/client"
import {
	PostpaidAuditFooterNote,
	PostpaidConflictBox,
	postpaidConflictStatus,
	PostpaidDecisionSummary,
} from "@/features/admin/components/admin-postpaid-decision-parts"
import {
	PostpaidListError,
	PostpaidListPaging,
	PostpaidListSkeleton,
	waiveStatusBadge,
} from "@/features/admin/components/admin-postpaid-list-parts"
import { AdminPostpaidWaiveDetailsDialog } from "@/features/admin/components/admin-postpaid-waive-details-dialog"
import { POSTPAID_ADMIN_PAGE_SIZE } from "@/features/admin/lib/postpaid-admin-tabs"
import { waiveHistoryHref } from "@/features/admin/lib/waive-history-href"
import { env } from "@/env"
import { formatPhpAmount, formatPostpaidDate } from "@/features/tokens/lib/postpaid-display"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

type WaiveAdminClient = {
	tokens: {
		adminListPostpaidWaiveRequests: (
			input: AdminListPostpaidWaiveRequestsInput
		) => Promise<AdminListPostpaidWaiveRequestsResult>
		/** CAS (T-008 §3.3): only a pending request can be decided. */
		adminApprovePostpaidWaiveRequest: (input: {
			requestId: string
			reason: string
			expectedStatus: "pending"
		}) => Promise<PostpaidWaiveRequest>
		adminRejectPostpaidWaiveRequest: (input: {
			requestId: string
			reason: string
			expectedStatus: "pending"
		}) => Promise<PostpaidWaiveRequest>
	}
}

const client = orpcClient as unknown as WaiveAdminClient

export const WAIVE_REQUESTS_QUERY_KEY = ["admin", "postpaid-waive-requests"] as const

type StatusFilter = PostpaidWaiveRequestStatus | "all"
export type WaiveDecisionKind = "approve" | "reject"
type PendingDecision = { kind: WaiveDecisionKind; request: AdminPostpaidWaiveRequest }

const STATUS_LABELS: Record<StatusFilter, string> = {
	all: "All statuses",
	pending: "Pending",
	approved: "Approved",
	rejected: "Rejected",
	cancelled: "Cancelled",
}

function monthLabel(monthKey: string): string {
	if (monthKey === "all") return "All time"
	const [year, mon] = monthKey.split("-").map(Number)
	if (!year || !mon) return monthKey
	return new Date(year, mon - 1, 1).toLocaleDateString("en-PH", {
		month: "long",
		year: "numeric",
	})
}

/** ENP postpaid waive requests — shared by Superadmin and Accounting. */
export function AdminPostpaidWaiveRequestsPanel({
	lockedUserId,
}: {
	/** When set, scopes the list to one ENP (per-ENP waive history page). */
	lockedUserId?: string
} = {}) {
	const pathname = usePathname()
	const queryClient = useQueryClient()
	const [decision, setDecision] = React.useState<PendingDecision | null>(null)
	const [detailId, setDetailId] = React.useState<string | null>(null)
	const [status, setStatus] = React.useState<StatusFilter>(lockedUserId ? "all" : "pending")
	const [monthKey, setMonthKey] = React.useState("all")
	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(0)

	React.useEffect(() => {
		const t = window.setTimeout(() => {
			const next = searchInput.trim()
			if (next !== search) {
				setSearch(next)
				setPage(0)
			}
		}, 300)
		return () => window.clearTimeout(t)
	}, [searchInput, search])

	const offset = page * POSTPAID_ADMIN_PAGE_SIZE
	const listQ = useQuery({
		queryKey: [
			...WAIVE_REQUESTS_QUERY_KEY,
			"list",
			lockedUserId ?? "all-enps",
			status,
			monthKey,
			search,
			offset,
		],
		staleTime: 15_000,
		placeholderData: keepPreviousData,
		queryFn: () =>
			client.tokens.adminListPostpaidWaiveRequests({
				...(status === "all" ? {} : { status }),
				...(lockedUserId ? { userId: lockedUserId } : {}),
				monthKey,
				...(search ? { search } : {}),
				limit: POSTPAID_ADMIN_PAGE_SIZE,
				offset,
			}),
	})

	const onDecided = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: WAIVE_REQUESTS_QUERY_KEY }),
			queryClient.invalidateQueries({ queryKey: ["admin", "postpaid-statements"] }),
		])

	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const enp = listQ.data?.enp ?? null
	const monthOptions = React.useMemo(() => {
		// Always list every calendar month through the current one, even months with no requests.
		return ["all", ...buildCalendarMonthKeys(listQ.data?.months ?? [])]
	}, [listQ.data?.months])

	const emptyMessage = search
		? `No results for “${search}”.`
		: status === "pending" && monthKey === "all"
			? "No pending waive requests."
			: "No waive requests match these filters."

	const scoped = Boolean(lockedUserId)

	return (
		<Card>
			<CardContent className="space-y-4">
				{scoped && enp ? (
					<div className="border-b pb-3">
						<p className="font-medium">{enp.name}</p>
						<p className="text-muted-foreground text-sm">{enp.email}</p>
					</div>
				) : null}
				<div className="flex flex-wrap items-end gap-3">
					<div className="min-w-56 flex-1 space-y-1.5">
						<Label htmlFor="waive-search" className="sr-only">
							Search
						</Label>
						<Input
							id="waive-search"
							type="search"
							value={searchInput}
							onChange={e => setSearchInput(e.target.value)}
							placeholder={
								scoped
									? "Search client, email, or appointment"
									: "Search ENP, client, email, or appointment"
							}
						/>
					</div>
					<div className="w-full space-y-1.5 sm:w-44">
						<Label htmlFor="waive-status">Status</Label>
						<Select
							value={status}
							onValueChange={value => {
								setStatus((value as StatusFilter) || (scoped ? "all" : "pending"))
								setPage(0)
							}}
						>
							<SelectTrigger id="waive-status" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">{STATUS_LABELS.all}</SelectItem>
								{PostpaidWaiveRequestStatusEnum.options.map(option => (
									<SelectItem key={option} value={option}>
										{STATUS_LABELS[option]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="w-full space-y-1.5 sm:w-52">
						<Label htmlFor="waive-month">Month waived</Label>
						<Select
							value={monthKey}
							onValueChange={value => {
								setMonthKey(String(value ?? "all"))
								setPage(0)
							}}
						>
							<SelectTrigger id="waive-month" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{monthOptions.map(option => (
									<SelectItem key={option} value={option}>
										{monthLabel(option)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>
				<p className="text-muted-foreground -mt-2 text-xs">
					Filters by when the request was approved or rejected. Pending rows only appear when Month
					is All time.
				</p>

				{listQ.isPending ? (
					<PostpaidListSkeleton />
				) : listQ.isError ? (
					<PostpaidListError
						message="Could not load waive requests."
						onRetry={() => void listQ.refetch()}
					/>
				) : items.length === 0 ? (
					<p className="text-muted-foreground py-6 text-center text-sm">{emptyMessage}</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								{scoped ? null : <TableHead>ENP</TableHead>}
								<TableHead>Charge</TableHead>
								<TableHead className="text-right">Qredits</TableHead>
								<TableHead>Reason</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Requested on</TableHead>
								<TableHead>Waived on</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(request => {
								const badge = waiveStatusBadge(request.status)
								const historyHref = waiveHistoryHref(request.userId, pathname)
								return (
									<TableRow key={request.id}>
										{scoped ? null : (
											<TableCell>
												<Link
													href={historyHref}
													className="hover:text-primary font-medium underline-offset-2 hover:underline"
												>
													{request.enpName}
												</Link>
												<p className="text-muted-foreground text-xs">{request.enpEmail}</p>
											</TableCell>
										)}
										<TableCell className="max-w-48">
											<p className="font-medium">{request.chargeLabel}</p>
											{request.appointmentTitle ? (
												<p className="text-muted-foreground truncate text-xs">
													{request.appointmentTitle}
													{request.clientName ? ` · ${request.clientName}` : ""}
												</p>
											) : null}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatQreditsLabel(request.requestedTokens)}
											<span className="text-muted-foreground block text-xs">
												{formatPhpAmount(request.postpaidPhp)}
											</span>
										</TableCell>
										<TableCell className="max-w-56 text-sm">
											<p className="line-clamp-3 whitespace-pre-wrap" title={request.reason}>
												{request.reason}
											</p>
										</TableCell>
										<TableCell>
											<Badge variant={badge.variant}>{badge.label}</Badge>
										</TableCell>
										<TableCell className="tabular-nums">
											{formatPostpaidDate(request.createdAt)}
										</TableCell>
										<TableCell className="tabular-nums">
											{request.decidedAt ? formatPostpaidDate(request.decidedAt) : "—"}
										</TableCell>
										<TableCell>
											<div className="flex justify-end gap-1.5">
												<Button
													type="button"
													size="sm"
													variant="link"
													onClick={() => setDetailId(request.id)}
												>
													View details
												</Button>
												{request.status === "pending" ? (
													<>
														<Button
															type="button"
															size="sm"
															onClick={() => setDecision({ kind: "approve", request })}
														>
															Approve
														</Button>
														<Button
															type="button"
															size="sm"
															variant="ghost"
															onClick={() => setDecision({ kind: "reject", request })}
														>
															Reject
														</Button>
													</>
												) : null}
											</div>
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				)}

				{!listQ.isPending && !listQ.isError ? (
					<PostpaidListPaging page={page} total={total} onPageChange={setPage} />
				) : null}
			</CardContent>

			<AdminPostpaidWaiveDetailsDialog
				requestId={detailId}
				onClose={() => setDetailId(null)}
				onDecide={(kind, request) => setDecision({ kind, request })}
			/>
			<WaiveDecisionDialog
				decision={decision}
				onClose={() => setDecision(null)}
				onDecided={onDecided}
			/>
		</Card>
	)
}

/** Accounting page still imports the card name. */
export function AdminPostpaidWaiveRequestsCard(props: { lockedUserId?: string } = {}) {
	return <AdminPostpaidWaiveRequestsPanel {...props} />
}

function waiveStatusLabel(status: string): string {
	return (STATUS_LABELS as Record<string, string>)[status] ?? status
}

function WaiveDecisionDialog({
	decision,
	onClose,
	onDecided,
}: {
	decision: PendingDecision | null
	onClose: () => void
	onDecided: () => Promise<unknown>
}) {
	const [reason, setReason] = React.useState("")
	const [showReasonError, setShowReasonError] = React.useState(false)
	const [conflictStatus, setConflictStatus] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (decision) {
			setReason("")
			setShowReasonError(false)
			setConflictStatus(null)
		}
	}, [decision])

	const paidStatement =
		decision?.request.statementStatus === "paid" ||
		decision?.request.statementStatus === "settled"

	const decideM = useMutation({
		mutationFn: async (input: PendingDecision & { reason: string }) =>
			input.kind === "approve"
				? client.tokens.adminApprovePostpaidWaiveRequest({
						requestId: input.request.id,
						reason: input.reason.trim(),
						expectedStatus: "pending",
					})
				: client.tokens.adminRejectPostpaidWaiveRequest({
						requestId: input.request.id,
						reason: input.reason.trim(),
						expectedStatus: "pending",
					}),
		onSuccess: async (result, variables) => {
			if (result.status === "approved") {
				const onPaidBill =
					variables.request.statementStatus === "paid" ||
					variables.request.statementStatus === "settled"
				toast.success("Waive request approved", {
					description: onPaidBill
						? `Waived ${formatQreditsLabel(result.requestedTokens)}. Statement stays paid — reimburse the overpayment outside the app. The ENP was emailed your remarks.`
						: `Waived ${formatQreditsLabel(result.requestedTokens)}. The ENP was emailed your remarks.`,
				})
			} else {
				toast.success("Waive request rejected", { description: "The ENP was emailed your reason." })
			}
			onClose()
			await onDecided()
		},
		onError: async err => {
			const current = postpaidConflictStatus(err)
			if (current) {
				// Keep the dialog (and the typed reason) open with the conflict state (design §7).
				setConflictStatus(current)
				await onDecided()
				return
			}
			toast.error(getOrpcMutationErrorMessage(err))
		},
	})

	const valid = reason.trim().length > 0

	return (
		<Dialog
			open={decision !== null}
			onOpenChange={open => {
				if (!open) onClose()
			}}
		>
			<DialogContent className="z-[60] sm:max-w-md" overlayClassName="z-[60]">
				{decision ? (
					<form
						className="space-y-4"
						onSubmit={e => {
							e.preventDefault()
							if (conflictStatus) {
								onClose()
								return
							}
							if (!valid) {
								setShowReasonError(true)
								return
							}
							decideM.mutate({ ...decision, reason })
						}}
					>
						<DialogHeader>
							<DialogTitle>
								{decision.kind === "approve" ? "Approve waive request?" : "Reject waive request?"}
							</DialogTitle>
							<DialogDescription>
								{decision.kind === "approve"
									? paidStatement
										? "This charge is on a paid statement. Approving keeps the payment on record and creates an overpayment — reimburse the ENP outside the app. They are emailed your remarks."
										: "The ENP no longer owes the waived charge on this statement. They are emailed your remarks."
									: "The ENP is emailed your reason."}
							</DialogDescription>
						</DialogHeader>
						<PostpaidDecisionSummary
							rows={[
								{
									label: "ENP",
									value: `${decision.request.enpName} · ${decision.request.enpEmail}`,
								},
								{ label: "Charge", value: decision.request.chargeLabel },
								{
									label: "Amount",
									value: `${formatQreditsLabel(decision.request.requestedTokens)} (${formatPhpAmount(decision.request.postpaidPhp)})`,
								},
								{
									label: "Status",
									value: (
										<Badge variant="secondary">
											{waiveStatusLabel(conflictStatus ?? decision.request.status)}
										</Badge>
									),
								},
								...(decision.request.enpRefundedClient
									? [
											{
												label: "Client refund",
												value: decision.request.refundProofFileObjectId ? (
													<a
														href={`${apiBase}/v1/files/${encodeURIComponent(decision.request.refundProofFileObjectId)}`}
														target="_blank"
														rel="noopener noreferrer"
														className="text-primary text-sm font-medium underline underline-offset-2"
													>
														ENP refunded client — View proof
													</a>
												) : (
													"ENP refunded client"
												),
											},
										]
									: []),
							]}
						/>
						{decision.kind === "approve" ? (
							<blockquote className="bg-muted/40 rounded-lg border-l-2 p-3 text-sm whitespace-pre-wrap">
								{decision.request.reason}
							</blockquote>
						) : null}
						<div className="space-y-1.5">
							<Label htmlFor="postpaid-waive-decision-reason">
								{decision.kind === "approve"
									? "Remarks (the ENP will see this)"
									: "Reason (the ENP will see this)"}
							</Label>
							<Textarea
								id="postpaid-waive-decision-reason"
								value={reason}
								maxLength={500}
								aria-invalid={showReasonError && !valid ? true : undefined}
								aria-describedby={
									showReasonError && !valid ? "postpaid-waive-decision-reason-error" : undefined
								}
								onChange={e => setReason(e.target.value)}
							/>
							{showReasonError && !valid ? (
								<p id="postpaid-waive-decision-reason-error" className="text-destructive text-xs">
									{decision.kind === "approve"
										? "Enter remarks to approve this request."
										: "Enter a reason to reject this request."}
								</p>
							) : null}
						</div>
						{conflictStatus ? (
							<PostpaidConflictBox
								detail={`This request was already ${
									conflictStatus === "approved" || conflictStatus === "rejected"
										? conflictStatus
										: "decided"
								}.`}
							/>
						) : null}
						<PostpaidAuditFooterNote />
						<DialogFooter className="gap-2">
							<Button
								type="button"
								variant="outline"
								disabled={decideM.isPending}
								onClick={onClose}
							>
								Cancel
							</Button>
							{conflictStatus ? (
								<Button type="submit">Refresh</Button>
							) : (
								<Button
									type="submit"
									variant={decision.kind === "reject" ? "destructive" : "default"}
									disabled={decideM.isPending || (showReasonError && !valid)}
								>
									{decideM.isPending
										? "Saving…"
										: decision.kind === "approve"
											? "Approve waive"
											: "Reject request"}
								</Button>
							)}
						</DialogFooter>
					</form>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
