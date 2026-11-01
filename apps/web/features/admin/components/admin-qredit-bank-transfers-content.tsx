"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	AdminExternalTokenPurchase,
	AdminExternalTokenPurchaseFilter,
	ExternalTokenPurchaseProofStatus,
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
import {
	useAdminConfirmExternalTokenPurchaseMutation,
	useAdminExternalTokenPurchasesQuery,
	useAdminRejectExternalTokenPurchaseMutation,
	useExternalTokenPurchaseProofUrlMutation,
} from "@/features/tokens/api/tokens.hooks"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

const FILTER_OPTIONS: { value: AdminExternalTokenPurchaseFilter; label: string }[] = [
	{ value: "submitted", label: "Submitted (to review)" },
	{ value: "awaiting_proof", label: "Awaiting proof" },
	{ value: "rejected", label: "Rejected" },
	{ value: "confirmed", label: "Confirmed" },
	{ value: "all", label: "All" },
]

const STATUS_LABELS: Record<ExternalTokenPurchaseProofStatus, string> = {
	submitted: "Submitted",
	awaiting_proof: "Awaiting proof",
	rejected: "Rejected",
	confirmed: "Confirmed",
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

function statusVariant(status: ExternalTokenPurchaseProofStatus) {
	if (status === "confirmed") return "default" as const
	if (status === "rejected") return "destructive" as const
	return "secondary" as const
}

/** Inline viewer for the ENP's transfer receipt (image, or PDF in an iframe). */
function TransferProofDialog({
	purchase,
	onOpenChange,
}: {
	purchase: AdminExternalTokenPurchase | null
	onOpenChange: (open: boolean) => void
}) {
	const proofUrl = useExternalTokenPurchaseProofUrlMutation()
	const { mutate, reset } = proofUrl
	const paymentIntentId = purchase?.paymentIntentId ?? null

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
		<Dialog open={Boolean(purchase)} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[85vh] max-w-3xl flex-col gap-3 sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>Proof of payment</DialogTitle>
					<DialogDescription>
						{purchase
							? `${purchase.enpName ?? purchase.enpEmail ?? "ENP"} · ${formatPhp(purchase.amountPhp)}${
									purchase.referenceNo ? ` · Reference no. ${purchase.referenceNo}` : ""
								}`
							: null}
					</DialogDescription>
				</DialogHeader>
				<div className="bg-muted/40 min-h-0 flex-1 overflow-auto rounded-md border">
					{proofUrl.isPending || !proof ? (
						<p className="text-muted-foreground p-4 text-sm">Loading proof…</p>
					) : proofIsImage ? (
						// eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimizable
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

/** Super-admin review of ENP Qredit purchases paid by bank transfer to Quanby. */
export function AdminQreditBankTransfersContent() {
	const [filter, setFilter] = React.useState<AdminExternalTokenPurchaseFilter>("submitted")
	const [page, setPage] = React.useState(1)
	const listQ = useAdminExternalTokenPurchasesQuery(filter, page)
	const confirmM = useAdminConfirmExternalTokenPurchaseMutation()
	const rejectM = useAdminRejectExternalTokenPurchaseMutation()

	const [proofTarget, setProofTarget] = React.useState<AdminExternalTokenPurchase | null>(null)
	const [confirmTarget, setConfirmTarget] = React.useState<AdminExternalTokenPurchase | null>(null)
	const [confirmAmount, setConfirmAmount] = React.useState("")
	const [rejectTarget, setRejectTarget] = React.useState<AdminExternalTokenPurchase | null>(null)
	const [rejectReason, setRejectReason] = React.useState("")

	const closeProof = React.useCallback((open: boolean) => {
		if (!open) setProofTarget(null)
	}, [])

	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const pageSize = listQ.data?.pageSize ?? 20
	const pageCount = Math.max(1, Math.ceil(total / pageSize))

	const confirmRemainingPhp = confirmTarget
		? Math.max(
				0,
				(confirmTarget.statementAmountPhp ?? confirmTarget.amountPhp) -
					(confirmTarget.amountPaidPhp ?? 0)
			)
		: 0
	const confirmAmountValue = Math.floor(Number(confirmAmount) || 0)
	const confirmIsStatement = confirmTarget?.kind === "postpaid_statement"
	const confirmIsPartial =
		confirmIsStatement && confirmAmountValue > 0 && confirmAmountValue < confirmRemainingPhp

	function openConfirm(row: AdminExternalTokenPurchase) {
		setConfirmTarget(row)
		const remaining = Math.max(
			0,
			(row.statementAmountPhp ?? row.amountPhp) - (row.amountPaidPhp ?? 0)
		)
		setConfirmAmount(String(row.kind === "postpaid_statement" ? remaining : row.amountPhp))
	}

	function handleConfirm() {
		if (!confirmTarget) return
		const target = confirmTarget
		if (target.kind === "postpaid_statement") {
			if (confirmAmountValue < 1) {
				toast.error("Enter the amount received from the bank transfer")
				return
			}
			if (confirmAmountValue > confirmRemainingPhp) {
				toast.error(
					`Amount cannot exceed the remaining balance of ${formatPhp(confirmRemainingPhp)}`
				)
				return
			}
		}
		confirmM.mutate(
			{
				paymentIntentId: target.paymentIntentId,
				...(target.kind === "postpaid_statement" ? { amountReceivedPhp: confirmAmountValue } : {}),
			},
			{
				onSuccess: () => {
					toast.success(
						target.kind === "postpaid_statement"
							? confirmIsPartial
								? `Recorded ${formatPhp(confirmAmountValue)} · ${formatPhp(confirmRemainingPhp - confirmAmountValue)} still due`
								: `Confirmed · statement marked paid for ${target.enpName ?? target.enpEmail ?? "the ENP"}`
							: `Confirmed · ${formatQreditsLabel(target.tokensToCredit)} added for ${target.enpName ?? target.enpEmail ?? "the ENP"}`
					)
					setConfirmTarget(null)
					setConfirmAmount("")
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not confirm transfer")),
			}
		)
	}

	function handleReject(e: React.FormEvent) {
		e.preventDefault()
		if (!rejectTarget) return
		const reason = rejectReason.trim()
		if (!reason) {
			toast.error("Enter a reason so the ENP knows what to fix")
			return
		}
		rejectM.mutate(
			{ paymentIntentId: rejectTarget.paymentIntentId, reason },
			{
				onSuccess: () => {
					toast.success("Proof rejected · the ENP can upload a new one")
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
				<CardTitle className="text-base">Bank transfers</CardTitle>
				<div className="flex items-center gap-2">
					<Label htmlFor="qredit-transfer-filter" className="text-muted-foreground text-xs">
						Status
					</Label>
					<Select
						value={filter}
						onValueChange={value => {
							if (typeof value !== "string") return
							setFilter(value as AdminExternalTokenPurchaseFilter)
							setPage(1)
						}}
					>
						<SelectTrigger id="qredit-transfer-filter" className="w-52">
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
						{getOrpcMutationErrorMessage(listQ.error, "Could not load bank transfers")}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No bank transfers in this list.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead className="text-right">Amount</TableHead>
								<TableHead className="text-right">Qredits</TableHead>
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
										<div className="font-medium">{row.enpName ?? "—"}</div>
										<div className="text-muted-foreground text-xs">{row.enpEmail ?? ""}</div>
									</TableCell>
									<TableCell className="text-right tabular-nums">
										<div>{formatPhp(row.amountPhp)}</div>
										{row.kind === "postpaid_statement" &&
										row.statementAmountPhp !== null &&
										row.statementAmountPhp !== undefined &&
										(row.amountPaidPhp ?? 0) > 0 ? (
											<div className="text-muted-foreground text-xs">
												of {formatPhp(row.statementAmountPhp)} · {formatPhp(row.amountPaidPhp ?? 0)}{" "}
												paid
											</div>
										) : row.kind === "postpaid_statement" &&
										  row.statementAmountPhp !== null &&
										  row.statementAmountPhp !== undefined ? (
											<div className="text-muted-foreground text-xs">
												statement {formatPhp(row.statementAmountPhp)}
											</div>
										) : null}
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{row.kind === "postpaid_statement"
											? "—"
											: row.tokensToCredit.toLocaleString("en-PH")}
									</TableCell>
									<TableCell className="tabular-nums">{row.referenceNo ?? "—"}</TableCell>
									<TableCell className="text-xs">{formatDateTime(row.proofSubmittedAt)}</TableCell>
									<TableCell>
										<Badge variant={statusVariant(row.proofStatus)}>
											{STATUS_LABELS[row.proofStatus]}
										</Badge>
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
											{row.proofStatus === "submitted" ? (
												<>
													<Button size="sm" onClick={() => openConfirm(row)}>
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

			<TransferProofDialog purchase={proofTarget} onOpenChange={closeProof} />

			<AlertDialog
				open={Boolean(confirmTarget)}
				onOpenChange={open => {
					if (!open) {
						setConfirmTarget(null)
						setConfirmAmount("")
					}
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Confirm this bank transfer?</AlertDialogTitle>
						<AlertDialogDescription>
							{confirmTarget
								? confirmIsStatement
									? `Enter the amount that reached Quanby's account${
											confirmTarget.referenceNo ? ` (reference ${confirmTarget.referenceNo})` : ""
										}. Statement total ${formatPhp(
											confirmTarget.statementAmountPhp ?? confirmTarget.amountPhp
										)}${
											(confirmTarget.amountPaidPhp ?? 0) > 0
												? ` · ${formatPhp(confirmTarget.amountPaidPhp ?? 0)} already recorded`
												: ""
										} · ${formatPhp(confirmRemainingPhp)} still due.`
									: `Only confirm after checking that ${formatPhp(confirmTarget.amountPhp)}${
											confirmTarget.referenceNo ? ` (reference ${confirmTarget.referenceNo})` : ""
										} reached Quanby's account. ${formatQreditsLabel(confirmTarget.tokensToCredit)} will be added to ${
											confirmTarget.enpName ?? confirmTarget.enpEmail ?? "the ENP"
										}'s balance right away.`
								: null}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{confirmIsStatement ? (
						<div className="space-y-1.5">
							<Label htmlFor="qredit-transfer-confirm-amount">Amount received (₱)</Label>
							<Input
								id="qredit-transfer-confirm-amount"
								type="number"
								min={1}
								max={confirmRemainingPhp}
								step={1}
								inputMode="numeric"
								value={confirmAmount}
								onChange={e => setConfirmAmount(e.target.value)}
								disabled={confirmM.isPending}
							/>
						</div>
					) : null}
					<AlertDialogFooter>
						<AlertDialogCancel disabled={confirmM.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={confirmM.isPending}
							onClick={e => {
								e.preventDefault()
								handleConfirm()
							}}
						>
							{confirmM.isPending
								? "Confirming…"
								: confirmIsStatement
									? confirmIsPartial
										? "Record partial payment"
										: "Confirm & mark paid"
									: "Confirm & add Qredits"}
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
								The ENP sees this reason and can upload a new receipt.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-1.5">
							<Label htmlFor="qredit-transfer-reject-reason">Reason</Label>
							<Textarea
								id="qredit-transfer-reject-reason"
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
