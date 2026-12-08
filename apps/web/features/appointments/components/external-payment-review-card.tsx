"use client"

import * as React from "react"
import { toast } from "sonner"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useBookingQuotePaymentStatusQuery,
	useConfirmExternalQuotePaymentMutation,
	useRejectExternalQuotePaymentMutation,
} from "@/features/appointments/api/appointments.hooks"
import { ExternalPaymentDetailsList } from "@/features/appointments/components/external-payment-panel"
import { ExternalPaymentProofDialog } from "@/features/appointments/components/external-payment-proof-dialog"

function formatSubmittedAt(iso: string | null): string | null {
	if (!iso) return null
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
}

interface ExternalPaymentReviewCardProps {
	appointmentId: string
	enabled?: boolean
	className?: string
	/**
	 * RON-187: `confirmed-readonly` shows Payment confirmed + View proof only (no Confirm/Reject).
	 * Used once CTC stage is paid_ready.
	 */
	variant?: "review" | "confirmed-readonly"
}

/**
 * ENP/secretary view of a quote paid directly to the ENP: shows the client's proof and lets
 * the ENP confirm (books the appointment) or reject it (client uploads again).
 */
export function ExternalPaymentReviewCard({
	appointmentId,
	enabled = true,
	className,
	variant = "review",
}: ExternalPaymentReviewCardProps) {
	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		pollWhileUnpaid: false,
	})
	const confirm = useConfirmExternalQuotePaymentMutation()
	const reject = useRejectExternalQuotePaymentMutation()
	const [rejectOpen, setRejectOpen] = React.useState(false)
	const [proofOpen, setProofOpen] = React.useState(false)
	const [reason, setReason] = React.useState("")

	const { refetch } = statusQ
	React.useEffect(() => {
		if (!enabled) return
		return subscribeQlegalEvent("appointments:payment-updated", event => {
			if (event.appointmentId === appointmentId) void refetch()
		})
	}, [appointmentId, enabled, refetch])

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const summary = status?.externalPayment
	const readonly = variant === "confirmed-readonly"
	if (!enabled || !status || !summary) return null
	if (!readonly && status.paid) return null

	const submitted = summary.proofStatus === "submitted" || readonly
	const submittedAt = formatSubmittedAt(summary.proofSubmittedAt)
	const amountDuePhp =
		typeof status.amountDuePhp === "number" ? status.amountDuePhp : (status.totalFeePhp ?? 0)
	const busy = confirm.isPending || reject.isPending

	function handleConfirm() {
		confirm.mutate(
			{ id: appointmentId },
			{
				onSuccess: () => toast.success("Payment confirmed — the appointment is booked"),
				onError: err =>
					toast.error(getOrpcMutationErrorMessage(err, "Could not confirm the payment")),
			}
		)
	}

	function handleReject(e: React.FormEvent) {
		e.preventDefault()
		const trimmed = reason.trim()
		if (!trimmed || reject.isPending) return
		reject.mutate(
			{ id: appointmentId, reason: trimmed },
			{
				onSuccess: () => {
					toast.success("The client was asked to upload a new proof of payment")
					setRejectOpen(false)
					setReason("")
				},
				onError: err =>
					toast.error(getOrpcMutationErrorMessage(err, "Could not reject the payment")),
			}
		)
	}

	if (readonly) {
		return (
			<div className={cn("space-y-2 rounded-lg border p-3", className)}>
				<p className="text-sm font-medium text-green-700 dark:text-green-400">
					Payment confirmed
				</p>
				<div className="flex flex-wrap gap-2">
					<Button type="button" variant="outline" size="sm" onClick={() => setProofOpen(true)}>
						View proof
					</Button>
				</div>
				<ExternalPaymentProofDialog
					appointmentId={appointmentId}
					open={proofOpen}
					onOpenChange={setProofOpen}
					referenceNo={summary.referenceNo}
				/>
			</div>
		)
	}

	return (
		<div className={cn("space-y-3 rounded-lg border p-3", className)}>
			<div className="flex items-center justify-between gap-2">
				<p className="text-sm font-medium">Direct payment</p>
				<Badge variant={submitted ? "default" : "secondary"}>
					{submitted
						? "Proof submitted"
						: summary.proofStatus === "rejected"
							? "Waiting for new proof"
							: "Waiting for payment"}
				</Badge>
			</div>
			<ExternalPaymentDetailsList summary={summary} amountDuePhp={amountDuePhp} />

			{submitted ? (
				<div className="space-y-3">
					<dl className="grid gap-1 text-sm">
						{summary.referenceNo ? (
							<div className="flex justify-between gap-3">
								<dt className="text-muted-foreground">Reference no.</dt>
								<dd className="font-medium tabular-nums">{summary.referenceNo}</dd>
							</div>
						) : null}
						{submittedAt ? (
							<div className="flex justify-between gap-3">
								<dt className="text-muted-foreground">Submitted</dt>
								<dd>{submittedAt}</dd>
							</div>
						) : null}
					</dl>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Check that the amount arrived in your account before confirming.
					</p>
					<div className="flex flex-wrap gap-2">
						<Button type="button" variant="outline" size="sm" onClick={() => setProofOpen(true)}>
							View proof
						</Button>
						<Button type="button" size="sm" onClick={handleConfirm} disabled={busy}>
							{confirm.isPending ? "Confirming…" : "Confirm payment"}
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="text-destructive"
							onClick={() => setRejectOpen(true)}
							disabled={busy}
						>
							Reject
						</Button>
					</div>
				</div>
			) : (
				<p className="text-muted-foreground text-xs leading-relaxed">
					{summary.proofStatus === "rejected"
						? "You rejected the last proof. The client can upload a new one."
						: "The client hasn't uploaded proof of payment yet."}
				</p>
			)}

			<ExternalPaymentProofDialog
				appointmentId={appointmentId}
				open={proofOpen}
				onOpenChange={setProofOpen}
				referenceNo={summary.referenceNo}
			/>

			<Dialog open={rejectOpen} onOpenChange={setRejectOpen} disablePointerDismissal>
				<DialogContent>
					<form onSubmit={handleReject} className="space-y-4">
						<DialogHeader>
							<DialogTitle>Reject proof of payment</DialogTitle>
							<DialogDescription>
								Tell the client what&apos;s wrong so they can send a new proof.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-1.5">
							<Label htmlFor={`external-reject-reason-${appointmentId}`}>Reason</Label>
							<Textarea
								id={`external-reject-reason-${appointmentId}`}
								value={reason}
								onChange={e => setReason(e.target.value)}
								maxLength={500}
								placeholder="e.g. The amount hasn't arrived in my account yet."
								disabled={reject.isPending}
							/>
						</div>
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => setRejectOpen(false)}
								disabled={reject.isPending}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								variant="destructive"
								disabled={!reason.trim() || reject.isPending}
							>
								{reject.isPending ? "Rejecting…" : "Reject proof"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	)
}
