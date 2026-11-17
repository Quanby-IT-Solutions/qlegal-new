"use client"

import * as React from "react"
import {
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	FileEditIcon,
	Search01Icon,
	Upload04Icon,
	UserBlock01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	commissionNotarizationGaps,
	formatCannotNotarizeReason,
	roleLabel,
	type AdminEnpCommissionCertificate,
	type AdminListEnpCommissionCertificatesInput,
	type AdminUploadEnpCommissionCertificateResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader } from "@/core/components/ui/card"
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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { openCommissionApplicationFile } from "@/features/enp-commission-application/lib/commission-application-file-actions"
import {
	useAdminEnpCommissionCertificatesQuery,
	useApproveEnpCommissionCertificateMutation,
	useRejectEnpCommissionCertificateMutation,
} from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"
import { AdminUploadCertificateDialog } from "@/features/enp-commission-certificate/components/admin-upload-certificate-dialog"
import { NpnVerifyTool } from "@/features/enp-commission-certificate/components/npn-verify-tool"
import { RevokeCertificateDialog } from "@/features/enp-commission-certificate/components/revoke-certificate-dialog"
import {
	formatManilaAdminDate,
	formatManilaAdminDateTime,
	formatManilaDay,
} from "@/features/enp-commission-certificate/lib/format-manila"
import { isCertificateChangedError } from "@/features/enp-commission-certificate/lib/orpc-error-info"

/**
 * What the signed-in reviewer may do on this page, from the bootstrap capabilities (T-008 §6).
 * Super Admin and Operations Admin get all four; Admin reviews pending certificates only.
 */
export type CommissionCertificateCapabilities = {
	revoke: boolean
	reapproveRevoked: boolean
	npnLookup: boolean
	/** Upload on behalf approves and clears a revocation, so it rides on re-approval. */
	uploadOnBehalf: boolean
}

export const NO_CERTIFICATE_CAPABILITIES: CommissionCertificateCapabilities = {
	revoke: false,
	reapproveRevoked: false,
	npnLookup: false,
	uploadOnBehalf: false,
}

export function certificateCapabilitiesFrom(
	capabilities: readonly string[] | null | undefined
): CommissionCertificateCapabilities {
	const has = (c: string) => Boolean(capabilities?.includes(c))
	return {
		revoke: has("certificates.revoke"),
		reapproveRevoked: has("certificates.reapproveRevoked"),
		npnLookup: has("certificates.npnLookup"),
		uploadOnBehalf: has("certificates.reapproveRevoked"),
	}
}

type StatusFilter = Exclude<NonNullable<AdminListEnpCommissionCertificatesInput["status"]>, "all">

const STATUS_FILTERS: readonly StatusFilter[] = [
	"pending",
	"approved",
	"rejected",
	"revoked",
	"none",
	"missing_credentials",
]

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
	pending: "Pending",
	approved: "Approved",
	rejected: "Rejected",
	revoked: "Revoked",
	none: "No certificate",
	missing_credentials: "Missing credentials",
}

const STATUS_BADGE: Record<
	AdminEnpCommissionCertificate["status"],
	{ label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
	none: { label: "None", variant: "outline" },
	pending: { label: "Pending", variant: "secondary" },
	approved: { label: "Approved", variant: "default" },
	rejected: { label: "Rejected", variant: "destructive" },
	revoked: { label: "Revoked", variant: "destructive" },
}

/** Submitted and Reviewed times are Philippine time whatever the browser's zone (Ken answer 4). */
function formatDate(value: string | null): string {
	return formatManilaAdminDateTime(value)
}

function formatShortDate(value: string | null): string {
	return value ? formatManilaDay(value) : "Missing"
}

/**
 * `Can't notarize: missing Roll number, NPN number; …` for an approved row, or null. Display only;
 * the server's strict notarial guard decides (T-007 upload on behalf).
 */
function cannotNotarizeReason(row: AdminEnpCommissionCertificate): string | null {
	return formatCannotNotarizeReason(commissionNotarizationGaps(row))
}

type MetricCardProps = {
	label: string
	value: number
	change?: string
	detail: string
	icon: typeof FileEditIcon
	iconClassName?: string
}

function MetricCard({ label, value, change, detail, icon, iconClassName }: MetricCardProps) {
	return (
		<Card className="border-border/80 bg-card/80 shadow-sm shadow-black/5 dark:shadow-black/20">
			<CardContent className="flex items-start gap-3 p-4">
				<div
					className={cn(
						"flex size-10 shrink-0 items-center justify-center rounded-xl",
						iconClassName
					)}
				>
					<HugeiconsIcon icon={icon} className="size-5" strokeWidth={1.8} />
				</div>
				<div className="min-w-0">
					<p className="text-muted-foreground text-sm font-medium">{label}</p>
					<div className="mt-1 flex items-baseline gap-2">
						<p className="text-foreground text-2xl font-semibold tracking-tight">
							{value.toLocaleString("en-PH")}
						</p>
						{change ? (
							<span className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
								{change}
							</span>
						) : null}
					</div>
					<p className="text-muted-foreground mt-0.5 text-xs">{detail}</p>
				</div>
			</CardContent>
		</Card>
	)
}

function SectionTitle({
	icon,
	children,
}: {
	icon: typeof FileEditIcon
	children: React.ReactNode
}) {
	return (
		<div className="flex items-center gap-2.5">
			<HugeiconsIcon icon={icon} className="text-primary size-5" strokeWidth={1.8} />
			<h2 className="text-foreground text-base font-semibold">{children}</h2>
		</div>
	)
}

const CERTIFICATE_CHANGED_MESSAGE =
	"This certificate changed since you opened it. Refresh and review it again."

export function AdminEnpCommissionCertificatesContent({
	capabilities = NO_CERTIFICATE_CAPABILITIES,
}: {
	capabilities?: CommissionCertificateCapabilities
}) {
	const [filter, setFilter] = React.useState<StatusFilter>("pending")
	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState<string | undefined>()
	const [page, setPage] = React.useState(1)
	const [rejecting, setRejecting] = React.useState<AdminEnpCommissionCertificate | null>(null)
	const [reason, setReason] = React.useState("")
	const [revoking, setRevoking] = React.useState<AdminEnpCommissionCertificate | null>(null)
	const [uploadingFor, setUploadingFor] = React.useState<AdminEnpCommissionCertificate | null>(null)

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			const trimmed = searchInput.trim()
			setSearch(trimmed.length >= 2 ? trimmed : undefined)
			setPage(1)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const listQ = useAdminEnpCommissionCertificatesQuery({
		status: filter,
		search,
		page,
		pageSize: 10,
	})
	const pendingQ = useAdminEnpCommissionCertificatesQuery({
		status: "pending",
		page: 1,
		pageSize: 1,
	})
	const approvedQ = useAdminEnpCommissionCertificatesQuery({
		status: "approved",
		page: 1,
		pageSize: 1,
	})
	const rejectedQ = useAdminEnpCommissionCertificatesQuery({
		status: "rejected",
		page: 1,
		pageSize: 1,
	})
	const revokedQ = useAdminEnpCommissionCertificatesQuery({
		status: "revoked",
		page: 1,
		pageSize: 1,
	})
	const approve = useApproveEnpCommissionCertificateMutation()
	const reject = useRejectEnpCommissionCertificateMutation()

	const view = (fileObjectId: string | null) => {
		if (!fileObjectId) return
		void openCommissionApplicationFile(fileObjectId).catch((e: unknown) =>
			toast.error(
				e instanceof Error
					? e.message
					: "Certificate file is missing from storage. Ask the ENP to re-upload it from Profile."
			)
		)
	}

	const onApprove = (row: AdminEnpCommissionCertificate) => {
		if (
			!window.confirm(
				row.revokedLineage
					? `Re-approve ${row.fullName}? This restores notarization if their other credentials are valid. The revocation stays in history.`
					: `Approve ${row.fullName}? They will skip the certification course and become an ENP immediately.`
			)
		) {
			return
		}
		approve.mutate(
			{ userId: row.userId, expectedRevision: row.revision },
			{
				onSuccess: () => toast.success(`${row.fullName} is now an ENP`),
				onError: e => {
					if (isCertificateChangedError(e)) return showCertificateChanged(e)
					toast.error(getOrpcMutationErrorMessage(e, "Could not approve certificate"))
				},
			}
		)
	}

	// A stale approve or reject, like a stale upload: the list is refreshed, show the changed message.
	const showCertificateChanged = (e: unknown) => {
		toast.error(getOrpcMutationErrorMessage(e, CERTIFICATE_CHANGED_MESSAGE), {
			description: "The list has been refreshed.",
		})
	}

	const onConfirmReject = () => {
		if (!rejecting) return
		const trimmed = reason.trim()
		if (!trimmed) {
			toast.error("Add a reason so the applicant knows what to fix")
			return
		}
		reject.mutate(
			{ userId: rejecting.userId, reason: trimmed, expectedRevision: rejecting.revision },
			{
				onSuccess: () => {
					toast.success("Certificate rejected")
					setRejecting(null)
					setReason("")
				},
				onError: e => {
					if (isCertificateChangedError(e)) {
						// The list refreshes on error (see the hook); the dialog's row is stale, so close it.
						setRejecting(null)
						setReason("")
						return showCertificateChanged(e)
					}
					toast.error(getOrpcMutationErrorMessage(e, "Could not reject certificate"))
				},
			}
		)
	}

	const rows = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const totalPages = Math.max(1, Math.ceil(total / 10))
	const busy = approve.isPending || reject.isPending || revoking !== null || uploadingFor !== null
	const summary = {
		pending: pendingQ.data?.total ?? 0,
		approved: approvedQ.data?.total ?? 0,
		rejected: rejectedQ.data?.total ?? 0,
		revoked: revokedQ.data?.total ?? 0,
	}
	// The dialog follows the refetched row, so a stale conflict shows the current approval.
	const revokingRow = revoking ? (rows.find(r => r.userId === revoking.userId) ?? revoking) : null
	const onRevoked = (row: AdminEnpCommissionCertificate) => {
		toast.success("Certificate revoked", {
			description: `${row.fullName} can no longer notarize. They'll get an email and a dashboard notice.`,
			action: {
				label: "Show revoked",
				onClick: () => {
					setFilter("revoked")
					setPage(1)
				},
			},
		})
	}
	const uploadingRow = uploadingFor
		? (rows.find(r => r.userId === uploadingFor.userId) ?? uploadingFor)
		: null
	const onUploaded = ({ certificate }: AdminUploadEnpCommissionCertificateResult) => {
		setUploadingFor(null)
		const paused = cannotNotarizeReason(certificate)
		toast.success("Certificate uploaded and approved", {
			description: paused
				? `${certificate.fullName} is approved. ${paused}.`
				: `${certificate.fullName} is approved. They'll get an email and a dashboard notice.`,
		})
	}
	React.useEffect(() => {
		// Only clamp after we have a real total. While the next page is loading,
		// `total` can briefly look like 0 and would otherwise snap back to page 1.
		if (!listQ.isFetched || listQ.isPlaceholderData) return
		if (page > totalPages) setPage(totalPages)
	}, [page, totalPages, listQ.isFetched, listQ.isPlaceholderData])

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
				<MetricCard
					label="Pending review"
					value={summary.pending}
					detail="Require attention"
					icon={Clock01Icon}
					iconClassName="bg-blue-500/10 text-blue-600 dark:text-blue-400"
				/>
				<MetricCard
					label="Approved"
					value={summary.approved}
					change="Active"
					detail="Successfully processed"
					icon={CheckmarkCircle02Icon}
					iconClassName="bg-blue-500/10 text-blue-600 dark:text-blue-400"
				/>
				<MetricCard
					label="Rejected"
					value={summary.rejected}
					detail="Needs clarification"
					icon={Cancel01Icon}
					iconClassName="bg-rose-500/10 text-rose-600 dark:text-rose-400"
				/>
				<MetricCard
					label="Revoked"
					value={summary.revoked}
					detail="Approval removed after review"
					icon={UserBlock01Icon}
					iconClassName="bg-red-500/10 text-red-700 dark:text-red-300"
				/>
				<MetricCard
					label="Missing notarial requirements"
					value={approvedQ.data?.missingNotarialRequirements ?? 0}
					detail="Approved ENPs needing credentials"
					icon={FileEditIcon}
					iconClassName="bg-amber-500/10 text-amber-700 dark:text-amber-400"
				/>
			</div>

			<Card className="border-border/80 bg-card/80 shadow-sm shadow-black/5 dark:shadow-black/20">
				<CardHeader className="border-border gap-4 border-b pb-4">
					<div className="flex items-center justify-between gap-3">
						<SectionTitle icon={FileEditIcon}>Recent certificates</SectionTitle>
					</div>
					<div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end md:justify-between">
						<div className="relative w-full md:max-w-md">
							<HugeiconsIcon
								icon={Search01Icon}
								className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
								strokeWidth={1.8}
							/>
							<Input
								value={searchInput}
								onChange={event => setSearchInput(event.target.value)}
								placeholder="Search by name, email, or phone…"
								aria-label="Search commission certificates"
								className="h-10 rounded-xl pl-9"
							/>
						</div>
						{capabilities.npnLookup ? <NpnVerifyTool /> : null}
						<div className="flex items-center gap-2">
							<Label
								htmlFor="certificate-status-filter"
								className="text-muted-foreground text-xs whitespace-nowrap"
							>
								Status
							</Label>
							<Select
								value={filter}
								onValueChange={value => {
									setFilter(
										STATUS_FILTERS.includes(value as StatusFilter)
											? (value as StatusFilter)
											: "pending"
									)
									setPage(1)
								}}
							>
									<SelectTrigger id="certificate-status-filter" className="h-10 w-48 rounded-xl">
									<SelectValue>{STATUS_FILTER_LABELS[filter]}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="pending">Pending</SelectItem>
									<SelectItem value="approved">Approved</SelectItem>
									<SelectItem value="rejected">Rejected</SelectItem>
									<SelectItem value="revoked">Revoked</SelectItem>
									<SelectItem value="none">No certificate</SelectItem>
									<SelectItem value="missing_credentials">Missing credentials</SelectItem>
								</SelectContent>
							</Select>
						</div>
					</div>
				</CardHeader>
				<CardContent className="p-0">
					{listQ.isPending ? (
						<p className="text-muted-foreground px-5 py-8 text-sm">Loading certificates…</p>
					) : listQ.isError ? (
						<p className="px-5 py-8 text-sm text-red-700 dark:text-red-300">
							{listQ.error instanceof Error ? listQ.error.message : "Could not load certificates"}
						</p>
					) : rows.length === 0 ? (
						<p className="text-muted-foreground px-5 py-8 text-sm">No certificates in this list.</p>
					) : (
						<div className="overflow-x-auto">
							<Table aria-busy={listQ.isFetching ? true : undefined}>
								<TableHeader>
									<TableRow className="bg-muted/50 hover:bg-muted/70">
										<TableHead className="pl-5">ENP</TableHead>
										<TableHead>Notarial requirements</TableHead>
										<TableHead>Services provided</TableHead>
										<TableHead>Status</TableHead>
										<TableHead>Submitted at (PHT)</TableHead>
										<TableHead>Reviewed (PHT)</TableHead>
										<TableHead className="pr-5 text-right">Actions</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{rows.map(row => (
										<TableRow key={row.userId} className="hover:bg-muted/50">
											<TableCell className="pl-5">
												<div className="text-foreground font-medium">{row.fullName}</div>
												<div className="text-muted-foreground text-xs">{row.email}</div>
												{row.phone ? (
													<div className="text-muted-foreground text-xs">{row.phone}</div>
												) : null}
											</TableCell>
											<TableCell className="min-w-52 align-top">
												{row.status === "approved" ? (
													(() => {
														const paused = cannotNotarizeReason(row)
														return (
															<div className="space-y-1 text-xs">
																<div
																	className={cn(
																		"font-medium",
																		paused
																			? "text-amber-700 dark:text-amber-400"
																			: "text-emerald-700 dark:text-emerald-300"
																	)}
																>
																	{paused ?? "Credentials complete"}
																</div>
																<div className="text-muted-foreground">
																	Valid until: {formatShortDate(row.commissionValidUntil)}
																</div>
															</div>
														)
													})()
												) : (
													<span className="text-muted-foreground text-xs">
														Checked after approval
													</span>
												)}
											</TableCell>
											<TableCell className="min-w-36 align-top">
												{row.status !== "approved" ? (
													<span className="text-muted-foreground text-xs">
														Checked after approval
													</span>
												) : row.servicesProvided.length ? (
													<div className="flex flex-wrap gap-1">
														{row.servicesProvided.map(service => (
															<Badge key={service} variant="outline" className="text-xs">
																{service}
															</Badge>
														))}
													</div>
												) : (
													<span className="text-muted-foreground text-xs">Not set</span>
												)}
											</TableCell>
											<TableCell>
												<div className="flex flex-wrap gap-1">
													<Badge variant={STATUS_BADGE[row.status].variant}>
														{row.status === "revoked" ? (
															<HugeiconsIcon
																icon={UserBlock01Icon}
																data-icon="inline-start"
																strokeWidth={1.8}
															/>
														) : null}
														{STATUS_BADGE[row.status].label}
													</Badge>
													{row.revokedLineage && row.status !== "revoked" ? (
														<Badge variant="outline">
															<HugeiconsIcon
																icon={UserBlock01Icon}
																data-icon="inline-start"
																strokeWidth={1.8}
															/>
															Previously revoked
														</Badge>
													) : null}
												</div>
												{row.uploadedByEmail && row.status === "approved" ? (
													<div className="text-muted-foreground mt-1 text-xs">
														Uploaded for them by {row.uploadedByEmail}
													</div>
												) : null}
												{row.status === "rejected" && row.rejectionReason ? (
													<div className="text-muted-foreground mt-1 max-w-56 text-xs">
														{row.rejectionReason}
													</div>
												) : null}
												{row.status === "revoked" ? (
													<>
														<div className="text-muted-foreground mt-1 text-xs">
															Revoked {formatManilaAdminDateTime(row.revokedAt)}
														</div>
														{row.revocationReason ? (
															<div className="mt-1 max-w-56 text-xs break-words whitespace-pre-wrap">
																Reason: {row.revocationReason}
															</div>
														) : null}
													</>
												) : row.revokedLineage ? (
													<div className="text-muted-foreground mt-1 max-w-56 text-xs">
														Replacement for a certificate revoked{" "}
														{formatManilaAdminDate(row.revokedAt)}. Re-approval needs a{" "}
														{roleLabel("super_admin")} or {roleLabel("maxwell")}.
													</div>
												) : null}
											</TableCell>
											<TableCell className="text-muted-foreground text-sm">
												{formatDate(row.submittedAt)}
											</TableCell>
											<TableCell className="text-muted-foreground text-sm">
												{row.status === "revoked" ? (
													<>
														{formatDate(row.revokedAt)}
														{row.revokedByEmail ? (
															<div className="text-xs">Revoked by {row.revokedByEmail}</div>
														) : null}
														{row.reviewedAt ? (
															<div className="text-xs">
																Approved {formatManilaAdminDate(row.reviewedAt)}
																{row.reviewedByEmail ? ` by ${row.reviewedByEmail}` : ""}
															</div>
														) : null}
													</>
												) : (
													<>
														{formatDate(row.reviewedAt)}
														{row.reviewedByEmail ? (
															<div className="text-xs">by {row.reviewedByEmail}</div>
														) : null}
													</>
												)}
											</TableCell>
											<TableCell className="pr-5">
												<div className="flex justify-end gap-2">
													<Button
														size="sm"
														variant="outline"
														disabled={!row.fileObjectId}
														onClick={() => view(row.fileObjectId)}
													>
														View
													</Button>
													{row.status === "approved" && capabilities.revoke ? (
														<Button
															size="sm"
															variant="destructive"
															disabled={busy}
															aria-label={`Revoke certificate for ${row.fullName}`}
															onClick={() => setRevoking(row)}
														>
															Revoke
														</Button>
													) : null}
													{(row.status === "pending" || row.status === "rejected") &&
													(!row.revokedLineage || capabilities.reapproveRevoked) ? (
														<Button size="sm" disabled={busy} onClick={() => onApprove(row)}>
															{row.revokedLineage ? "Re-approve" : "Approve"}
														</Button>
													) : null}
													{capabilities.uploadOnBehalf ? (
														<Button
															size="sm"
															variant="outline"
															disabled={busy}
															aria-label={`Upload certificate for ${row.fullName}`}
															onClick={() => setUploadingFor(row)}
														>
															<HugeiconsIcon
																icon={Upload04Icon}
																data-icon="inline-start"
																strokeWidth={1.8}
															/>
															Upload
														</Button>
													) : null}
													{row.status === "pending" ? (
														<Button
															size="sm"
															variant="destructive"
															disabled={busy}
															onClick={() => {
																setReason("")
																setRejecting(row)
															}}
														>
															Reject
														</Button>
													) : null}
												</div>
												{(row.status === "pending" || row.status === "rejected") &&
												row.revokedLineage &&
												!capabilities.reapproveRevoked ? (
													<p className="text-muted-foreground mt-1 text-right text-xs">
														Re-approval isn&apos;t available for your role
													</p>
												) : null}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					)}
					<div className="border-border flex flex-col items-center gap-2 border-t px-5 py-4 sm:flex-row sm:justify-between">
						<p className="text-muted-foreground text-xs">
							{total === 0
								? "0 certificates"
								: `Showing ${(page - 1) * 10 + 1}–${Math.min(page * 10, total)} of ${total.toLocaleString("en-PH")} certificates`}{" "}
							· Page {page} of {totalPages}
						</p>
						<div className="flex items-center gap-2">
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={page <= 1 || listQ.isFetching}
								onClick={() => setPage(current => Math.max(1, current - 1))}
							>
								Previous
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={page >= totalPages || listQ.isFetching}
								onClick={() => setPage(current => Math.min(totalPages, current + 1))}
							>
								Next
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>

			{uploadingRow ? (
				<AdminUploadCertificateDialog
					key={uploadingRow.userId}
					row={uploadingRow}
					onClose={() => setUploadingFor(null)}
					onUploaded={onUploaded}
				/>
			) : null}

			{revokingRow ? (
				<RevokeCertificateDialog
					key={revokingRow.userId}
					row={revokingRow}
					onClose={() => setRevoking(null)}
					onView={view}
					onRevoked={onRevoked}
				/>
			) : null}

			<Dialog
				open={rejecting !== null}
				onOpenChange={open => {
					if (!open) setRejecting(null)
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Reject certificate</DialogTitle>
						<DialogDescription>
							{rejecting?.fullName} will see this reason and can upload a corrected certificate.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="reject-reason">Reason</Label>
						<Textarea
							id="reject-reason"
							value={reason}
							maxLength={500}
							placeholder="e.g. Certificate is blurry or expired"
							onChange={e => setReason(e.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setRejecting(null)}>
							Cancel
						</Button>
						<Button variant="destructive" disabled={reject.isPending} onClick={onConfirmReject}>
							{reject.isPending ? "Rejecting…" : "Reject"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
