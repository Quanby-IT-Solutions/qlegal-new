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
	useExternalQuotePaymentProofUrlMutation,
	useRejectExternalQuotePaymentMutation,
} from "@/features/appointments/api/appointments.hooks"
import { ExternalPaymentDetailsList } from "@/features/appointments/components/external-payment-panel"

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
}

/**
 * ENP/secretary view of a quote paid directly to the ENP: shows the client's proof and lets
 * the ENP confirm (books the appointment) or reject it (client uploads again).
 */
export function ExternalPaymentReviewCard({
	appointmentId,
	enabled = true,
	className,
}: ExternalPaymentReviewCardProps) {
	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		pollWhileUnpaid: false,
	})
	const confirm = useConfirmExternalQuotePaymentMutation()
	const reject = useRejectExternalQuotePaymentMutation()
	const proofUrl = useExternalQuotePaymentProofUrlMutation()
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
	if (!enabled || !status || !summary || status.paid) return null

	const submitted = summary.proofStatus === "submitted"
	const submittedAt = formatSubmittedAt(summary.proofSubmittedAt)
	const amountDuePhp =
		typeof status.amountDuePhp === "number" ? status.amountDuePhp : (status.totalFeePhp ?? 0)
	const busy = confirm.isPending || reject.isPending

	function handleViewProof() {
		setProofOpen(true)
		proofUrl.mutate(appointmentId, {
			onError: err => {
				setProofOpen(false)
				toast.error(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
			},
		})
	}

	const proof = proofUrl.data
	const proofIsImage = Boolean(proof?.mimeType?.startsWith("image/"))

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
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={handleViewProof}
							disabled={proofUrl.isPending}
						>
							{proofUrl.isPending ? "Opening…" : "View proof"}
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

			<Dialog open={proofOpen} onOpenChange={setProofOpen}>
				<DialogContent className="flex h-[85vh] max-w-3xl flex-col gap-3 sm:max-w-3xl">
					<DialogHeader>
						<DialogTitle>Proof of payment</DialogTitle>
						<DialogDescription>
							{summary.referenceNo ? `Reference no. ${summary.referenceNo}` : "Submitted by the client"}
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

			<Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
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
