"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Time04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	RECORDING_EXTENSION_PRICE_PHP,
	type MeetingRecording,
	type RecordingAccessExtension,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	QUOTE_PAYMENT_PROOF_ACCEPT,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"
import { QuanbyBankAccountsList } from "@/features/profile/components/quanby-bank-accounts-list"
import {
	useCancelRecordingAccessExtensionMutation,
	useCreateRecordingAccessExtensionMutation,
	useSubmitRecordingAccessExtensionProofMutation,
} from "@/features/recordings/api/recordings.hooks"
import { uploadRecordingExtensionProof } from "@/features/recordings/lib/upload-recording-extension-proof"

interface ExtendRecordingAccessDialogProps {
	recording: MeetingRecording | null
	open: boolean
	onOpenChange: (open: boolean) => void
}

/** Bank-transfer flow to extend an appointment's recordings (all parts) by 365 days for ₱50. */
export function ExtendRecordingAccessDialog({
	recording,
	open,
	onOpenChange,
}: ExtendRecordingAccessDialogProps) {
	const create = useCreateRecordingAccessExtensionMutation()
	const submit = useSubmitRecordingAccessExtensionProofMutation()
	const cancel = useCancelRecordingAccessExtensionMutation()
	const [extension, setExtension] = React.useState<RecordingAccessExtension | null>(null)
	const [file, setFile] = React.useState<File | null>(null)
	const [referenceNo, setReferenceNo] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [uploading, setUploading] = React.useState(false)
	const [bootstrapping, setBootstrapping] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	const appointmentId = recording?.appointmentId
	const fileObjectId = recording?.fileObjectId
	const { mutateAsync: createAsync, reset: resetCreate } = create

	React.useEffect(() => {
		if (!open || !appointmentId || !fileObjectId) {
			setExtension(null)
			setFile(null)
			setReferenceNo("")
			setError(null)
			setUploading(false)
			setBootstrapping(false)
			resetCreate()
			return
		}
		let cancelled = false
		setBootstrapping(true)
		setError(null)
		void createAsync({ appointmentId, fileObjectId })
			.then(result => {
				if (!cancelled) setExtension(result)
			})
			.catch(err => {
				if (!cancelled) {
					setError(getOrpcMutationErrorMessage(err, "Could not start the extension request."))
				}
			})
			.finally(() => {
				if (!cancelled) setBootstrapping(false)
			})
		return () => {
			cancelled = true
		}
	}, [appointmentId, createAsync, fileObjectId, open, resetCreate])

	const proofStatus = extension?.externalPayment.proofStatus ?? "awaiting_proof"
	const busy =
		bootstrapping || uploading || submit.isPending || cancel.isPending || create.isPending

	function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
		const next = e.target.files?.[0] ?? null
		setError(next ? validateQuotePaymentProofFile(next) : null)
		setFile(next)
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (busy || !extension) return
		const ref = referenceNo.trim()
		if (!file) {
			setError("Attach a screenshot or receipt of your bank transfer.")
			return
		}
		if (!ref) {
			setError("Enter the reference number from your bank transfer.")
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
			const { fileObjectId: proofFileObjectId } = await uploadRecordingExtensionProof(
				extension.paymentIntentId,
				file
			)
			const next = await submit.mutateAsync({
				paymentIntentId: extension.paymentIntentId,
				proofFileObjectId,
				referenceNo: ref,
			})
			setExtension(next)
			toast.success("Proof of payment sent to Quanby")
			setFile(null)
			setReferenceNo("")
			if (fileInputRef.current) fileInputRef.current.value = ""
		} catch (err) {
			setError(getOrpcMutationErrorMessage(err, "Could not submit your proof of payment."))
		} finally {
			setUploading(false)
		}
	}

	async function handleCancel() {
		if (busy || !extension) return
		try {
			const next = await cancel.mutateAsync(extension.paymentIntentId)
			setExtension(next)
			onOpenChange(false)
			toast.success("Extension request cancelled")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not cancel this request."))
		}
	}

	const title = recording?.appointmentTitle || recording?.fileName || "Recording"

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Extend recording access</DialogTitle>
					<DialogDescription>
						Pay 1 Qredit (₱{RECORDING_EXTENSION_PRICE_PHP}) by bank transfer to Quanby Solutions,
						Inc. to keep all recordings of &ldquo;{title}&rdquo; accessible for 365 more days. One
						payment covers every part and any rescheduled meeting of this appointment. Qredit prices
						are exclusive of VAT, which is added on top.
					</DialogDescription>
				</DialogHeader>

				{bootstrapping ? (
					<p className="text-muted-foreground text-sm">Preparing your extension request…</p>
				) : error && !extension ? (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				) : proofStatus === "confirmed" ? (
					<div className="space-y-3">
						<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={2}
								className="text-emerald-600 dark:text-emerald-400"
							/>
							<AlertTitle className="text-emerald-800 dark:text-emerald-200">
								Access extended
							</AlertTitle>
							<AlertDescription>
								<p className="text-muted-foreground text-left text-xs leading-relaxed">
									Quanby confirmed your bank transfer. All recordings of this appointment are
									available for another year.
								</p>
							</AlertDescription>
						</Alert>
						<Button type="button" size="sm" onClick={() => onOpenChange(false)}>
							Done
						</Button>
					</div>
				) : proofStatus === "submitted" ? (
					<Alert>
						<HugeiconsIcon icon={Time04Icon} strokeWidth={2} />
						<AlertTitle>Under review by Quanby</AlertTitle>
						<AlertDescription>
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Proof sent
								{extension?.externalPayment.referenceNo
									? ` (reference ${extension.externalPayment.referenceNo})`
									: ""}
								. Access is extended once Quanby confirms the transfer (usually within 1 business
								day).
							</p>
						</AlertDescription>
					</Alert>
				) : (
					<div className="space-y-3">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Transfer ₱{RECORDING_EXTENSION_PRICE_PHP} (1 Qredit, plus VAT) to Quanby Solutions,
							Inc. (Landbank), then upload your receipt. Access is extended once Quanby confirms the
							transfer.
						</p>
						<QuanbyBankAccountsList amountDuePhp={RECORDING_EXTENSION_PRICE_PHP} />

						<form className="space-y-3" onSubmit={e => void handleSubmit(e)} noValidate>
							{proofStatus === "rejected" ? (
								<Alert variant="destructive">
									<AlertTitle>Quanby couldn&apos;t confirm your transfer</AlertTitle>
									<AlertDescription>
										<p className="text-left text-xs leading-relaxed">
											{extension?.externalPayment.rejectionReason ??
												"Please check the transfer and upload a new proof."}
										</p>
									</AlertDescription>
								</Alert>
							) : null}
							<div className="space-y-1.5">
								<Label htmlFor="recording-extension-ref">Reference number</Label>
								<Input
									id="recording-extension-ref"
									value={referenceNo}
									onChange={e => setReferenceNo(e.target.value)}
									maxLength={100}
									placeholder="e.g. 1234 567 890123"
									disabled={busy}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="recording-extension-file">Receipt or screenshot</Label>
								<Input
									ref={fileInputRef}
									id="recording-extension-file"
									type="file"
									accept={QUOTE_PAYMENT_PROOF_ACCEPT}
									onChange={handleFileChange}
									disabled={busy}
								/>
								<p className="text-muted-foreground text-xs">PDF, PNG, JPG, or WEBP up to 10MB.</p>
							</div>
							{error ? (
								<p className="text-destructive text-xs" role="alert">
									{error}
								</p>
							) : null}
							<div className="flex flex-col gap-2 sm:flex-row-reverse">
								<Button type="submit" size="sm" className="sm:flex-1" disabled={busy || !extension}>
									{uploading
										? "Uploading…"
										: submit.isPending
											? "Sending…"
											: "Submit proof of payment"}
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={busy || !extension}
									onClick={() => void handleCancel()}
								>
									{cancel.isPending ? "Cancelling…" : "Cancel request"}
								</Button>
							</div>
						</form>
					</div>
				)}
			</DialogContent>
		</Dialog>
	)
}
