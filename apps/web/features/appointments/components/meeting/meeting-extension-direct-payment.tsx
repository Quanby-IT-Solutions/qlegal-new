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
	formatExtensionBlockDurationPhrase,
	formatExtensionFeePhp,
} from "@/features/appointments/lib/meeting-extension-copy"
import {
	QUOTE_PAYMENT_PROOF_ACCEPT,
	uploadQuotePaymentProof,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"

/** Client proof upload and notary review for the extra meeting-time fee paid directly to the notary. */
export function MeetingExtensionDirectPayment({
	appointmentId,
	summary,
	amountDuePhp,
	blockMinutes = 30,
	isClient,
	isEnp,
	intentId,
	timeAlreadyGranted = false,
}: {
	appointmentId: string
	summary: ExternalQuotePaymentSummary
	amountDuePhp: number
	/** Minutes this extension adds (REN 30; consultation = quoted duration). */
	blockMinutes?: number
	isClient: boolean
	isEnp: boolean
	intentId?: string | null
	/** Extra time is already on the clock; confirm unlocks Docs instead of starting time. */
	timeAlreadyGranted?: boolean
}) {
	const feeLabel = formatExtensionFeePhp(amountDuePhp)
	const durationPhrase = formatExtensionBlockDurationPhrase(blockMinutes)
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
	const [replacing, setReplacing] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement>(null)
	const submitted = summary.proofStatus === "submitted"
	const showProofForm = isClient && (!submitted || replacing)

	React.useEffect(() => {
		if (!submitted) setReplacing(false)
	}, [submitted])

	function resetProofForm() {
		setFile(null)
		setError(null)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	function startReplace() {
		setReplacing(true)
		setReferenceNo(summary.referenceNo?.trim() ?? "")
		resetProofForm()
	}

	function cancelReplace() {
		setReplacing(false)
		setReferenceNo("")
		resetProofForm()
	}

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
			toast.success(
				replacing
					? "Updated proof sent to your notary"
					: "Proof of payment sent to your notary"
			)
			setReplacing(false)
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
					? `This is a new ${feeLabel} payment for the extra meeting time already added — do not reuse your earlier session receipt. Notarized documents stay locked until the notary confirms.`
					: `This is a new ${feeLabel} payment for the extra ${durationPhrase} — do not reuse your earlier session receipt. Pay the notary using the details below, then upload proof of this transfer.`}
			</p>
			<ExternalPaymentDetailsList summary={summary} amountDuePhp={amountDuePhp} />
			{summary.details.instructions ? (
				<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">
					{summary.details.instructions}
				</p>
			) : null}

			{isClient && submitted && !replacing ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs leading-relaxed">
						Proof sent{summary.referenceNo ? ` (reference ${summary.referenceNo})` : ""}. Waiting
						for the notary to confirm — the extra {durationPhrase} start only after they confirm.
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="w-full"
						onClick={startReplace}
					>
						Replace proof
					</Button>
				</div>
			) : null}

			{showProofForm ? (
				<form
					className="space-y-3 rounded-md border border-foreground/15 bg-background p-3"
					onSubmit={e => void handleSubmit(e)}
					noValidate
				>
					<div className="space-y-1">
						<p className="text-sm font-medium">
							{replacing ? "Replace proof of payment" : "Send proof of payment"}
						</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{replacing
								? `Upload a new receipt or screenshot for this ${feeLabel} transfer and update the reference if needed.`
								: `After you send the ${feeLabel}, enter that transfer’s reference number and upload its receipt or screenshot.`}
						</p>
					</div>
					{summary.proofStatus === "rejected" && !replacing ? (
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
					<div className="flex flex-col gap-2">
						<Button
							type="submit"
							size="sm"
							className="w-full"
							disabled={uploading || submit.isPending}
						>
							{uploading || submit.isPending
								? "Sending…"
								: replacing
									? "Replace proof of payment"
									: "Submit proof of payment"}
						</Button>
						{replacing ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="w-full"
								disabled={uploading || submit.isPending}
								onClick={cancelReplace}
							>
								Cancel
							</Button>
						) : null}
					</div>
				</form>
			) : null}

			{isEnp ? (
				<div className="space-y-2">
					{submitted ? (
						<>
							<p className="text-muted-foreground text-xs leading-relaxed">
								This is a separate {feeLabel} transfer for extra meeting time. Check that it
								arrived
								{summary.referenceNo ? ` (reference ${summary.referenceNo})` : ""} before
								confirming — not the earlier session fee.{" "}
								{timeAlreadyGranted
									? "Confirming unlocks notarized document view and download."
									: `Confirming starts the next ${durationPhrase} and charges Qredits.`}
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
														: `Payment confirmed. The next ${durationPhrase} have started.`
												),
											onError: err =>
												toast.error(
													getOrpcMutationErrorMessage(err, "Could not confirm the payment")
												),
										})
									}
								>
									{confirm.isPending ? "Confirming…" : `Confirm ${feeLabel} received`}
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
									: `You asked for a new proof. The next ${durationPhrase} start after you confirm the payment.`
								: `Waiting for the client to pay ${feeLabel} and upload proof.`}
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
