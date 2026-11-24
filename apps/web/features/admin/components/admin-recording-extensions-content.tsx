"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	AdminRecordingAccessExtension,
	AdminRecordingAccessExtensionFilter,
	AdminRecordingAccessExtensionProofStatus,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
import {
	useAdminConfirmRecordingAccessExtensionMutation,
	useAdminMarkRecordingAccessExtensionRefundedMutation,
	useAdminRecordingAccessExtensionsQuery,
	useAdminRejectRecordingAccessExtensionMutation,
	useRecordingAccessExtensionProofUrlMutation,
} from "@/features/recordings/api/recordings.hooks"

const FILTER_OPTIONS: { value: AdminRecordingAccessExtensionFilter; label: string }[] = [
	{ value: "submitted", label: "Submitted (to review)" },
	{ value: "awaiting_proof", label: "Awaiting proof" },
	{ value: "rejected", label: "Rejected" },
	{ value: "confirmed", label: "Confirmed" },
	{ value: "needs_refund", label: "Needs refund" },
	{ value: "refunded", label: "Refunded" },
	{ value: "all", label: "All" },
]

const STATUS_LABELS: Record<AdminRecordingAccessExtensionProofStatus, string> = {
	submitted: "Submitted",
	awaiting_proof: "Awaiting proof",
	rejected: "Rejected",
	confirmed: "Confirmed",
	refunded: "Refunded",
}

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

function formatDateTime(iso: string | null): string {
	if (!iso) return "—"
	const d = new Date(iso)
	return Number.isNaN(d.getTime())
		? "—"
		: d.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
}

function statusVariant(status: AdminRecordingAccessExtensionProofStatus) {
	if (status === "confirmed") return "default" as const
	if (status === "rejected") return "destructive" as const
	return "secondary" as const
}

function ExtensionProofDialog({
	row,
	onOpenChange,
}: {
	row: AdminRecordingAccessExtension | null
	onOpenChange: (open: boolean) => void
}) {
	const proofUrl = useRecordingAccessExtensionProofUrlMutation()
	const { mutate, reset } = proofUrl
	const paymentIntentId = row?.paymentIntentId ?? null

	React.useEffect(() => {
		if (!paymentIntentId) return
		reset()
		mutate(paymentIntentId, {
			onError: err => {
				onOpenChange(false)
				toast.error(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
			},
		})
	}, [mutate, onOpenChange, paymentIntentId, reset])

	const proof = proofUrl.data
	const proofIsImage = Boolean(proof?.mimeType?.startsWith("image/"))

	return (
		<Dialog open={Boolean(row)} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[85vh] max-w-3xl flex-col gap-3 sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>Proof of payment</DialogTitle>
					<DialogDescription>
						{row
							? `${row.userName ?? row.userEmail ?? "User"} · ${formatPhp(row.amountPhp)}${
									row.referenceNo ? ` · Reference no. ${row.referenceNo}` : ""
								}`
							: null}
					</DialogDescription>
				</DialogHeader>
				<div className="bg-muted/40 min-h-0 flex-1 overflow-auto rounded-md border">
					{proofUrl.isPending || !proof ? (
						<p className="text-muted-foreground p-4 text-sm">Loading proof…</p>
					) : proofIsImage ? (
						// eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
						<img
							src={proof.url}
							alt="Proof of payment"
							className="mx-auto h-auto max-w-full object-contain"
						/>
					) : (
						<iframe src={proof.url} title="Proof of payment" className="h-full w-full" />
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}

/** Admin / super-admin review of recording access extensions paid by bank transfer to Quanby. */
export function AdminRecordingExtensionsContent() {
	const [filter, setFilter] = React.useState<AdminRecordingAccessExtensionFilter>("submitted")
	const [page, setPage] = React.useState(1)
	const listQ = useAdminRecordingAccessExtensionsQuery(filter, page)
	const confirmM = useAdminConfirmRecordingAccessExtensionMutation()
	const rejectM = useAdminRejectRecordingAccessExtensionMutation()
	const refundedM = useAdminMarkRecordingAccessExtensionRefundedMutation()

	const [proofTarget, setProofTarget] = React.useState<AdminRecordingAccessExtension | null>(null)
	const [confirmTarget, setConfirmTarget] = React.useState<AdminRecordingAccessExtension | null>(
		null
	)
	const [rejectTarget, setRejectTarget] = React.useState<AdminRecordingAccessExtension | null>(null)
	const [refundTarget, setRefundTarget] = React.useState<AdminRecordingAccessExtension | null>(null)
	const [rejectReason, setRejectReason] = React.useState("")

	const closeProof = React.useCallback((open: boolean) => {
		if (!open) setProofTarget(null)
	}, [])

	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const pageSize = listQ.data?.pageSize ?? 20
	const pageCount = Math.max(1, Math.ceil(total / pageSize))

	function handleConfirm() {
		if (!confirmTarget) return
		const target = confirmTarget
		confirmM.mutate(target.paymentIntentId, {
			onSuccess: () => {
				toast.success(
					`Confirmed · all recordings extended for ${target.appointmentTitle || target.fileName}`
				)
				setConfirmTarget(null)
			},
			onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not confirm transfer")),
		})
	}

	function handleMarkRefunded() {
		if (!refundTarget) return
		const target = refundTarget
		refundedM.mutate(target.paymentIntentId, {
			onSuccess: () => {
				toast.success(`Marked as refunded · ${target.userName ?? target.userEmail ?? "the user"}`)
				setRefundTarget(null)
			},
			onError: err =>
				toast.error(getOrpcMutationErrorMessage(err, "Could not mark this request as refunded")),
		})
	}

	function handleReject(e: React.FormEvent) {
		e.preventDefault()
		if (!rejectTarget) return
		const reason = rejectReason.trim()
		if (!reason) {
			toast.error("Enter a reason so the user knows what to fix")
			return
		}
		rejectM.mutate(
			{ paymentIntentId: rejectTarget.paymentIntentId, reason },
			{
				onSuccess: () => {
					toast.success("Proof rejected · the user can upload a new one")
					setRejectTarget(null)
					setRejectReason("")
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not reject proof")),
			}
		)
	}

	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3 space-y-0">
				<CardTitle className="text-base">Recording extensions</CardTitle>
				<div className="flex items-center gap-2">
					<Label htmlFor="recording-extension-filter" className="text-muted-foreground text-xs">
						Status
					</Label>
					<Select
						value={filter}
						onValueChange={value => {
							if (typeof value !== "string") return
							setFilter(value as AdminRecordingAccessExtensionFilter)
							setPage(1)
						}}
					>
						<SelectTrigger id="recording-extension-filter" className="w-52">
							<SelectValue>
								{FILTER_OPTIONS.find(o => o.value === filter)?.label ?? "Status"}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{FILTER_OPTIONS.map(option => (
								<SelectItem key={option.value} value={option.value}>
									{option.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{listQ.isPending ? (
					<p className="text-muted-foreground text-sm">Loading…</p>
				) : listQ.isError ? (
					<p className="text-destructive text-sm">
						{getOrpcMutationErrorMessage(listQ.error, "Could not load extension requests")}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No extension requests in this list.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>User</TableHead>
								<TableHead>Recording</TableHead>
								<TableHead className="text-right">Amount</TableHead>
								<TableHead>Reference</TableHead>
								<TableHead>Submitted</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(row => (
								<TableRow key={row.paymentIntentId}>
									<TableCell>
										<div className="font-medium">{row.userName ?? "—"}</div>
										<div className="text-muted-foreground text-xs">{row.userEmail ?? ""}</div>
									</TableCell>
									<TableCell>
										<div className="font-medium">{row.appointmentTitle}</div>
										<div className="text-muted-foreground text-xs">{row.fileName}</div>
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{formatPhp(row.amountPhp)}
									</TableCell>
									<TableCell className="tabular-nums">{row.referenceNo ?? "—"}</TableCell>
									<TableCell className="text-xs">{formatDateTime(row.proofSubmittedAt)}</TableCell>
									<TableCell>
										{row.needsRefund && row.proofStatus === "submitted" ? null : (
											<Badge variant={statusVariant(row.proofStatus)}>
												{STATUS_LABELS[row.proofStatus]}
											</Badge>
										)}
										{row.needsRefund ? (
											<>
												<Badge variant="destructive" className="ml-1">
													Needs refund
												</Badge>
												<p className="text-muted-foreground mt-1 max-w-48 text-xs">
													Every recording was already covered by an earlier extension. Refund this
													transfer by hand.
												</p>
											</>
										) : null}
										{row.proofStatus === "rejected" && row.rejectionReason ? (
											<p className="text-muted-foreground mt-1 max-w-48 text-xs">
												{row.rejectionReason}
											</p>
										) : null}
									</TableCell>
									<TableCell className="text-right">
										<div className="flex items-center justify-end gap-2">
											{row.hasProof ? (
												<Button size="sm" variant="outline" onClick={() => setProofTarget(row)}>
													View proof
												</Button>
											) : null}
											{row.needsRefund ? (
												<Button size="sm" onClick={() => setRefundTarget(row)}>
													Mark refunded
												</Button>
											) : null}
											{row.proofStatus === "submitted" && !row.needsRefund ? (
												<>
													<Button size="sm" onClick={() => setConfirmTarget(row)}>
														Confirm
													</Button>
													<Button
														size="sm"
														variant="outline"
														onClick={() => {
															setRejectReason("")
															setRejectTarget(row)
														}}
													>
														Reject
													</Button>
												</>
											) : null}
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}

				{pageCount > 1 ? (
					<div className="flex items-center justify-end gap-2 text-sm">
						<Button
							size="sm"
							variant="outline"
							disabled={page <= 1}
							onClick={() => setPage(p => Math.max(1, p - 1))}
						>
							Previous
						</Button>
						<span className="text-muted-foreground tabular-nums">
							Page {page} of {pageCount}
						</span>
						<Button
							size="sm"
							variant="outline"
							disabled={page >= pageCount}
							onClick={() => setPage(p => p + 1)}
						>
							Next
						</Button>
					</div>
				) : null}
			</CardContent>

			<ExtensionProofDialog row={proofTarget} onOpenChange={closeProof} />

			<AlertDialog
				open={Boolean(confirmTarget)}
				onOpenChange={open => {
					if (!open) setConfirmTarget(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Confirm this bank transfer?</AlertDialogTitle>
						<AlertDialogDescription>
							{confirmTarget
								? `Only confirm after checking that ${formatPhp(confirmTarget.amountPhp)}${
										confirmTarget.referenceNo ? ` (reference ${confirmTarget.referenceNo})` : ""
									} reached Quanby's account. Access to "${
										confirmTarget.appointmentTitle || confirmTarget.fileName
									}" will be extended by 365 days. One confirmation covers every recording of the appointment, including all parts and rescheduled meetings.`
								: null}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={confirmM.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={confirmM.isPending}
							onClick={e => {
								e.preventDefault()
								handleConfirm()
							}}
						>
							{confirmM.isPending ? "Confirming…" : "Confirm & extend access"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={Boolean(refundTarget)}
				onOpenChange={open => {
					if (!open) setRefundTarget(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Mark this transfer as refunded?</AlertDialogTitle>
						<AlertDialogDescription>
							{refundTarget
								? `Only do this after you have sent ${formatPhp(refundTarget.amountPhp)}${
										refundTarget.referenceNo ? ` (reference ${refundTarget.referenceNo})` : ""
									} back to ${refundTarget.userName ?? refundTarget.userEmail ?? "the user"}. The request is closed as refunded and the user stops seeing it as waiting for confirmation. This can't be undone.`
								: null}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={refundedM.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={refundedM.isPending}
							onClick={e => {
								e.preventDefault()
								handleMarkRefunded()
							}}
						>
							{refundedM.isPending ? "Saving…" : "Mark refunded"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<Dialog
				open={Boolean(rejectTarget)}
				onOpenChange={open => {
					if (!open) setRejectTarget(null)
				}}
			>
				<DialogContent className="sm:max-w-md">
					<form className="space-y-4" onSubmit={handleReject}>
						<DialogHeader>
							<DialogTitle>Reject proof of payment</DialogTitle>
							<DialogDescription>
								The user sees this reason and can upload a new receipt.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-1.5">
							<Label htmlFor="recording-extension-reject-reason">Reason</Label>
							<Textarea
								id="recording-extension-reject-reason"
								value={rejectReason}
								onChange={e => setRejectReason(e.target.value)}
								maxLength={500}
								placeholder="e.g. We couldn't find this reference number in our account."
								disabled={rejectM.isPending}
							/>
						</div>
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={rejectM.isPending}
								onClick={() => setRejectTarget(null)}
							>
								Cancel
							</Button>
							<Button type="submit" variant="destructive" disabled={rejectM.isPending}>
								{rejectM.isPending ? "Rejecting…" : "Reject proof"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</Card>
	)
}
