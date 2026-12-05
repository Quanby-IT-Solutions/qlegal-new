"use client"

import * as React from "react"
import { Copy01Icon, Time04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { createPortal } from "react-dom"
import { toast } from "sonner"

import { EXTERNAL_PAYMENT_METHOD_LABELS, type ExternalQuotePaymentSummary } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useSubmitExternalQuotePaymentMutation } from "@/features/appointments/api/appointments.hooks"
import {
	QUOTE_PAYMENT_PROOF_ACCEPT,
	uploadQuotePaymentProof,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

async function copyValue(value: string, label: string) {
	try {
		await navigator.clipboard.writeText(value)
		toast.success(`${label} copied`)
	} catch {
		toast.error(`Could not copy ${label.toLowerCase()}`)
	}
}

function DetailRow({
	label,
	value,
	copyable,
}: {
	label: string
	value: string
	copyable?: boolean
}) {
	return (
		<div className="flex items-center justify-between gap-3 px-3 py-2">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="flex min-w-0 items-center gap-1 font-medium break-all tabular-nums">
				{value}
				{copyable ? (
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={`Copy ${label.toLowerCase()}`}
						onClick={() => void copyValue(value, label)}
					>
						<HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
					</Button>
				) : null}
			</dd>
		</div>
	)
}

export function ExternalPaymentDetailsList({
	summary,
	amountDuePhp,
}: {
	summary: ExternalQuotePaymentSummary
	amountDuePhp?: number
}) {
	const { details } = summary
	const numberLabel = details.method === "bank_transfer" ? "Account number" : "Mobile number"
	return (
		<dl className="divide-y rounded-lg border text-sm">
			<DetailRow label="Pay via" value={EXTERNAL_PAYMENT_METHOD_LABELS[details.method]} />
			{details.method === "bank_transfer" && details.bankName ? (
				<DetailRow label="Bank" value={details.bankName} />
			) : null}
			<DetailRow label="Account name" value={details.accountName} />
			<DetailRow label={numberLabel} value={details.accountNumber} copyable />
			{typeof amountDuePhp === "number" && amountDuePhp > 0 ? (
				<DetailRow label="Amount" value={formatPhp(amountDuePhp)} />
			) : null}
		</dl>
	)
}

interface ExternalPaymentPanelProps {
	appointmentId: string
	summary: ExternalQuotePaymentSummary
	amountDuePhp: number
	/**
	 * Mobile quote sheet: render a compact "Submit" button into this sticky-footer element
	 * instead of the inline full-width button. `null` while the element mounts.
	 */
	submitContainer?: HTMLElement | null
}

/** Client view of a quote the ENP asked to be paid directly (GCash, Maya, bank transfer). */
export function ExternalPaymentPanel({
	appointmentId,
	summary,
	amountDuePhp,
	submitContainer,
}: ExternalPaymentPanelProps) {
	const submitInFooter = submitContainer !== undefined
	const formId = `external-proof-form-${appointmentId}`
	const submit = useSubmitExternalQuotePaymentMutation()
	const [file, setFile] = React.useState<File | null>(null)
	const [referenceNo, setReferenceNo] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [uploading, setUploading] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement>(null)
	const referenceInputRef = React.useRef<HTMLInputElement>(null)
	const [invalidField, setInvalidField] = React.useState<"reference" | "receipt" | null>(null)
	/** File id from an upload whose proof submit did not finish. */
	const uploadedProofRef = React.useRef<{
		name: string
		size: number
		fileObjectId: string
	} | null>(null)

	const busy = uploading || submit.isPending
	const submitted = summary.proofStatus === "submitted"

	function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
		const next = e.target.files?.[0] ?? null
		setError(next ? validateQuotePaymentProofFile(next) : null)
		setFile(next)
		if (next && !validateQuotePaymentProofFile(next)) {
			setInvalidField(current => (current === "receipt" ? null : current))
		}
	}

	function revealInvalidField(field: "reference" | "receipt") {
		setInvalidField(field)
		if (!submitInFooter) return
		const el = field === "reference" ? referenceInputRef.current : fileInputRef.current
		requestAnimationFrame(() => {
			el?.scrollIntoView({ block: "center" })
			el?.focus()
		})
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (busy) return
		const ref = referenceNo.trim()
		if (!file) {
			setError("Attach a screenshot or receipt of your payment.")
			revealInvalidField(ref ? "receipt" : "reference")
			return
		}
		if (!ref) {
			setError("Enter the reference number from your payment.")
			revealInvalidField("reference")
			return
		}
		const fileError = validateQuotePaymentProofFile(file)
		if (fileError) {
			setError(fileError)
			revealInvalidField("receipt")
			return
		}
		setError(null)
		setInvalidField(null)
		setUploading(true)
		try {
			const previous = uploadedProofRef.current
			const fileObjectId =
				previous && previous.name === file.name && previous.size === file.size
					? previous.fileObjectId
					: (await uploadQuotePaymentProof(appointmentId, file)).fileObjectId
			uploadedProofRef.current = { name: file.name, size: file.size, fileObjectId }
			setUploading(false)
			await submit.mutateAsync({
				id: appointmentId,
				proofFileObjectId: fileObjectId,
				referenceNo: ref,
			})
			uploadedProofRef.current = null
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
				Your notary asked to be paid directly. Send the amount below, then upload your receipt so
				they can confirm your booking.
			</p>
			<ExternalPaymentDetailsList summary={summary} amountDuePhp={amountDuePhp} />
			{summary.details.instructions ? (
				<p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">
					{summary.details.instructions}
				</p>
			) : null}

			{submitted ? (
				<>
					<Alert>
						<HugeiconsIcon icon={Time04Icon} strokeWidth={2} />
						<AlertTitle>Waiting for your notary to confirm</AlertTitle>
						<AlertDescription>
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Proof sent{summary.referenceNo ? ` (reference ${summary.referenceNo})` : ""}. Your
								booking is confirmed once your notary checks the payment.
							</p>
						</AlertDescription>
					</Alert>
					{submitInFooter && submitContainer
						? createPortal(
								<div
									role="status"
									data-proof-submit=""
									aria-disabled="true"
									className="bg-muted text-muted-foreground pointer-events-none flex h-12 w-full items-center justify-center gap-1.5 rounded-xl px-2 text-center text-xs leading-tight font-medium"
								>
									<HugeiconsIcon
										icon={Time04Icon}
										strokeWidth={2}
										className="size-4 shrink-0"
										aria-hidden
									/>
									Waiting for your notary to approve your payment
								</div>,
								submitContainer
							)
						: null}
				</>
			) : (
				<form id={formId} className="space-y-3" onSubmit={e => void handleSubmit(e)} noValidate>
					{summary.proofStatus === "rejected" ? (
						<Alert variant="destructive">
							<AlertTitle>Your notary couldn&apos;t confirm the payment</AlertTitle>
							<AlertDescription>
								<p className="text-left text-xs leading-relaxed">
									{summary.rejectionReason ?? "Please check the payment and upload a new proof."}
								</p>
							</AlertDescription>
						</Alert>
					) : null}
					<div className="space-y-1.5">
						<Label htmlFor={`external-proof-ref-${appointmentId}`}>Reference number</Label>
						<Input
							ref={referenceInputRef}
							id={`external-proof-ref-${appointmentId}`}
							value={referenceNo}
							onChange={e => {
								setReferenceNo(e.target.value)
								if (e.target.value.trim()) {
									setInvalidField(current => (current === "reference" ? null : current))
								}
							}}
							maxLength={100}
							placeholder="e.g. 1234 567 890123"
							disabled={busy}
							aria-invalid={invalidField === "reference" || undefined}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor={`external-proof-file-${appointmentId}`}>Receipt or screenshot</Label>
						<Input
							ref={fileInputRef}
							id={`external-proof-file-${appointmentId}`}
							type="file"
							accept={QUOTE_PAYMENT_PROOF_ACCEPT}
							onChange={handleFileChange}
							disabled={busy}
							aria-invalid={invalidField === "receipt" || undefined}
						/>
						<p className="text-muted-foreground text-xs">PDF, PNG, JPG, or WEBP up to 10MB.</p>
					</div>
					{error ? (
						<p className="text-destructive text-xs" role="alert">
							{error}
						</p>
					) : null}
					{submitInFooter ? (
						submitContainer ? (
							createPortal(
								<Button
									type="submit"
									form={formId}
									data-proof-submit=""
									className="h-12 w-full rounded-xl text-base"
									disabled={busy}
								>
									{uploading ? "Uploading…" : submit.isPending ? "Sending…" : "Submit"}
								</Button>,
								submitContainer
							)
						) : null
					) : (
						<Button type="submit" size="sm" className="w-full" disabled={busy}>
							{uploading ? "Uploading…" : submit.isPending ? "Sending…" : "Submit proof of payment"}
						</Button>
					)}
				</form>
			)}
		</div>
	)
}
