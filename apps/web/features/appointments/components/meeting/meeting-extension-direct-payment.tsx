"use client"

import * as React from "react"
import { toast } from "sonner"

import type { ExternalQuotePaymentSummary } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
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
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useConfirmRenExtensionExternalPaymentMutation,
	useRejectRenExtensionExternalPaymentMutation,
	useSubmitRenExtensionExternalProofMutation,
} from "@/features/appointments/api/meeting.hooks"
import { ExternalPaymentDetailsList } from "@/features/appointments/components/external-payment-panel"
import { ExternalPaymentProofDialog } from "@/features/appointments/components/external-payment-proof-dialog"
import {
	QUOTE_PAYMENT_PROOF_ACCEPT,
	uploadQuotePaymentProof,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"

/** Client proof upload and notary review for the extra ₱50 paid directly to the notary. */
export function MeetingExtensionDirectPayment({
	appointmentId,
	summary,
	amountDuePhp,
	isClient,
	isEnp,
	intentId,
	timeAlreadyGranted = false,
}: {
	appointmentId: string
	summary: ExternalQuotePaymentSummary
	amountDuePhp: number
	isClient: boolean
	isEnp: boolean
	intentId?: string | null
	/** Extra 30 minutes are already on the clock; confirm unlocks Docs instead of starting time. */
	timeAlreadyGranted?: boolean
}) {
	const submit = useSubmitRenExtensionExternalProofMutation(appointmentId)
	const confirm = useConfirmRenExtensionExternalPaymentMutation(appointmentId)
	const reject = useRejectRenExtensionExternalPaymentMutation(appointmentId)
	const [file, setFile] = React.useState<File | null>(null)
	const [referenceNo, setReferenceNo] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [uploading, setUploading] = React.useState(false)
	const [rejectOpen, setRejectOpen] = React.useState(false)
	const [proofOpen, setProofOpen] = React.useState(false)
	const [reason, setReason] = React.useState("")
	const fileInputRef = React.useRef<HTMLInputElement>(null)
	const submitted = summary.proofStatus === "submitted"

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (uploading || submit.isPending) return
		const ref = referenceNo.trim()
		if (!file) {
			setError("Attach a screenshot or receipt of your payment.")
			return
		}
		if (!ref) {
			setError("Enter the reference number from your payment.")
			return
		}
		const fileError = validateQuotePaymentProofFile(file)
		if (fileError) {
			setError(fileError)
			return
		}
		setError(null)
		setUploading(true)
		try {
			const { fileObjectId } = await uploadQuotePaymentProof(appointmentId, file)
			setUploading(false)
			await submit.mutateAsync({ proofFileObjectId: fileObjectId, referenceNo: ref })
			toast.success("Proof of payment sent to your notary")
			setFile(null)
			setReferenceNo("")
			if (fileInputRef.current) fileInputRef.current.value = ""
		} catch (err) {
			setError(getOrpcMutationErrorMessage(err, "Could not submit your proof of payment."))
		} finally {
			setUploading(false)
		}
	}

	return (
		<div className="space-y-3">
			<p className="text-muted-foreground text-xs leading-relaxed">
				{timeAlreadyGranted
					? "Pay ₱50 directly to the notary for the extra meeting time already added. Notarized documents stay locked until the notary confirms."
					: "Pay ₱50 directly to the notary for the extra 30 minutes."}
			</p>
			<ExternalPaymentDetailsList summary={summary} amountDuePhp={amountDuePhp} />
			{summary.details.instructions ? (
				<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">
					{summary.details.instructions}
				</p>
			) : null}

			{isClient && submitted ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Proof sent{summary.referenceNo ? ` (reference ${summary.referenceNo})` : ""}. Waiting for
					the notary to confirm — the extra 30 minutes start only after they confirm.
				</p>
			) : null}

			{isClient && !submitted ? (
				<form
					className="space-y-3 rounded-md border border-foreground/15 bg-background p-3"
					onSubmit={e => void handleSubmit(e)}
					noValidate
				>
					<div className="space-y-1">
						<p className="text-sm font-medium">Send proof of payment</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							Pay using the account details above, then enter your reference number and upload a
							receipt or screenshot.
						</p>
					</div>
					{summary.proofStatus === "rejected" ? (
						<p className="text-destructive text-xs" role="alert">
							{summary.rejectionReason ??
								"The notary could not confirm that payment. Upload a new proof."}
						</p>
					) : null}
					<div className="space-y-1.5">
						<Label htmlFor={`ext-time-ref-${appointmentId}`}>Reference number</Label>
						<Input
							id={`ext-time-ref-${appointmentId}`}
							value={referenceNo}
							onChange={e => setReferenceNo(e.target.value)}
							maxLength={100}
							placeholder="e.g. GCash reference"
							disabled={uploading || submit.isPending}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor={`ext-time-file-${appointmentId}`}>Receipt or screenshot</Label>
						<Input
							ref={fileInputRef}
							id={`ext-time-file-${appointmentId}`}
							type="file"
							accept={QUOTE_PAYMENT_PROOF_ACCEPT}
							onChange={e => {
								const next = e.target.files?.[0] ?? null
								setError(next ? validateQuotePaymentProofFile(next) : null)
								setFile(next)
							}}
							disabled={uploading || submit.isPending}
						/>
					</div>
					{error ? (
						<p className="text-destructive text-xs" role="alert">
							{error}
						</p>
					) : null}
					<Button
						type="submit"
						size="sm"
						className="w-full"
						disabled={uploading || submit.isPending}
					>
						{uploading || submit.isPending ? "Sending…" : "Submit proof of payment"}
					</Button>
				</form>
			) : null}

			{isEnp ? (
				<div className="space-y-2">
					{submitted ? (
						<>
							<p className="text-muted-foreground text-xs leading-relaxed">
								Check that ₱50 arrived
								{summary.referenceNo ? ` (reference ${summary.referenceNo})` : ""} before
								confirming.{" "}
								{timeAlreadyGranted
									? "Confirming unlocks notarized document view and download."
									: "Confirming starts the next 30 minutes and charges 1 Qredit."}
							</p>
							<div className="flex flex-wrap gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => setProofOpen(true)}
								>
									View proof
								</Button>
								<Button
									type="button"
									size="sm"
									disabled={confirm.isPending || reject.isPending}
									onClick={() =>
										confirm.mutate(undefined as never, {
											onSuccess: () =>
												toast.success(
													timeAlreadyGranted
														? "Payment confirmed. Notarized documents are unlocked."
														: "Payment confirmed. The next 30 minutes have started."
												),
											onError: err =>
												toast.error(
													getOrpcMutationErrorMessage(err, "Could not confirm the payment")
												),
										})
									}
								>
									{confirm.isPending ? "Confirming…" : "Confirm ₱50 received"}
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="text-destructive"
									disabled={confirm.isPending || reject.isPending}
									onClick={() => setRejectOpen(true)}
								>
									Reject
								</Button>
							</div>
						</>
					) : (
						<p className="text-muted-foreground text-xs leading-relaxed">
							{summary.proofStatus === "rejected"
								? timeAlreadyGranted
									? "You asked for a new proof. Documents unlock after you confirm the payment."
									: "You asked for a new proof. The next 30 minutes start after you confirm the payment."
								: "Waiting for the client to pay ₱50 and upload proof."}
						</p>
					)}
					<ExternalPaymentProofDialog
						appointmentId={appointmentId}
						intentId={intentId}
						open={proofOpen}
						onOpenChange={setProofOpen}
						referenceNo={summary.referenceNo}
					/>
					<Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
						<DialogContent>
							<form
								className="space-y-4"
								onSubmit={e => {
									e.preventDefault()
									const trimmed = reason.trim()
									if (!trimmed || reject.isPending) return
									reject.mutate(
										{ reason: trimmed },
										{
											onSuccess: () => {
												toast.success("The client was asked to upload a new proof of payment")
												setRejectOpen(false)
												setReason("")
											},
											onError: err =>
												toast.error(
													getOrpcMutationErrorMessage(err, "Could not reject the payment")
												),
										}
									)
								}}
							>
								<DialogHeader>
									<DialogTitle>Reject proof of payment</DialogTitle>
									<DialogDescription>
										Tell the client what to fix so they can send a new proof.
									</DialogDescription>
								</DialogHeader>
								<div className="space-y-1.5">
									<Label htmlFor={`ext-time-reject-${appointmentId}`}>Reason</Label>
									<Textarea
										id={`ext-time-reject-${appointmentId}`}
										value={reason}
										onChange={e => setReason(e.target.value)}
										maxLength={500}
										disabled={reject.isPending}
									/>
								</div>
								<DialogFooter>
									<Button type="submit" disabled={reject.isPending || reason.trim().length === 0}>
										{reject.isPending ? "Rejecting…" : "Ask for a new proof"}
									</Button>
								</DialogFooter>
							</form>
						</DialogContent>
					</Dialog>
				</div>
			) : null}
		</div>
	)
}
