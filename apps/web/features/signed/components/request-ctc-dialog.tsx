"use client"

import * as React from "react"
import { format } from "date-fns"
import { toast } from "sonner"

import type { SignedDocument } from "@repo/contracts"
import { SignaturePad, type SignaturePadRef } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { uploadDocumentReviewFile } from "@/features/appointments/lib/upload-appointment-file"
import { CopyRequestVerificationPreview } from "@/features/legal-templates/components/copy-request-verification-form-dialog"
import type { CopyRequestVerificationData } from "@/features/legal-templates/types"

import { useCtcRequestPrefillQuery, useSubmitCtcRequestMutation } from "../api/signed.hooks"
import {
	ctcRequestFormError,
	initialCtcRequestForm,
	toSubmitCtcRequest,
	type CtcRequestFormState,
	type CtcSupportingUploads,
} from "../lib/ctc-request-form"

const LETTER_DATE_FORMAT = "MMMM d, yyyy"

export function TextField({
	id,
	label,
	value,
	onChange,
	multiline = false,
	readOnly = false,
	placeholder,
}: {
	id: string
	label: string
	value: string
	onChange?: (value: string) => void
	multiline?: boolean
	readOnly?: boolean
	placeholder?: string
}) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
			</Label>
			{multiline ? (
				<Textarea
					id={id}
					value={value}
					readOnly={readOnly}
					placeholder={placeholder}
					onChange={e => onChange?.(e.target.value)}
					className="min-h-16 text-sm"
				/>
			) : (
				<Input
					id={id}
					value={value}
					readOnly={readOnly}
					placeholder={placeholder}
					onChange={e => onChange?.(e.target.value)}
					className={readOnly ? "bg-muted/50 h-8 text-sm" : "h-8 text-sm"}
				/>
			)}
		</div>
	)
}

export function SupportingUpload({
	id,
	label,
	hint,
	notaryId,
	fileObjectId,
	onUploaded,
	disabled,
}: {
	id: string
	label: string
	hint: string
	notaryId: string
	fileObjectId: string | null
	onUploaded: (fileObjectId: string | null) => void
	disabled?: boolean
}) {
	const [uploading, setUploading] = React.useState(false)
	const [fileName, setFileName] = React.useState<string | null>(null)

	async function handleFile(file: File | undefined) {
		if (!file) return
		setUploading(true)
		try {
			const result = await uploadDocumentReviewFile({ file, notaryId, purpose: "notarization" })
			setFileName(file.name)
			onUploaded(result.fileObjectId)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Upload failed")
		} finally {
			setUploading(false)
		}
	}

	return (
		<div className="space-y-1.5 rounded-md border p-2.5">
			<Label htmlFor={id} className="text-xs font-medium">
				{label}
			</Label>
			<p className="text-muted-foreground text-[0.6875rem] leading-relaxed">{hint}</p>
			{fileObjectId ? (
				<div className="flex items-center justify-between gap-2 text-xs">
					<span className="truncate text-green-700 dark:text-green-400">
						Attached{fileName ? `: ${fileName}` : ""}
					</span>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() => {
							setFileName(null)
							onUploaded(null)
						}}
					>
						Remove
					</Button>
				</div>
			) : (
				<div className="flex items-center gap-2">
					<Input
						id={id}
						type="file"
						accept="application/pdf,image/png,image/jpeg"
						disabled={disabled || uploading}
						onChange={e => void handleFile(e.target.files?.[0])}
						className="h-8 text-xs"
					/>
					{uploading ? <Spinner className="size-4" /> : null}
				</div>
			)}
		</div>
	)
}

/**
 * RON-127 — the principal requests a Certified True Copy of a notarized record. The Copy Request
 * letter is prefilled from the record, the required supporting files are attached, and the
 * e-signature is the last step. The request goes only to the ENP who notarized the record.
 */
export function RequestCtcDialog({
	document,
	onOpenChange,
	kycVerified,
}: {
	document: SignedDocument | null
	onOpenChange: (open: boolean) => void
	kycVerified: boolean
}) {
	const open = Boolean(document)
	const ref = React.useMemo(
		() =>
			document
				? { appointmentId: document.appointmentId, documentFileId: document.documentFileId }
				: null,
		[document]
	)
	const prefillQ = useCtcRequestPrefillQuery(ref)
	const submit = useSubmitCtcRequestMutation()
	const [form, setForm] = React.useState<CtcRequestFormState | null>(null)
	const padRef = React.useRef<SignaturePadRef>(null)
	const [padHasSignature, setPadHasSignature] = React.useState(false)

	React.useEffect(() => {
		if (!open) {
			setForm(null)
			return
		}
		if (prefillQ.data && !form) {
			setForm(initialCtcRequestForm(prefillQ.data, format(new Date(), LETTER_DATE_FORMAT)))
		}
	}, [open, prefillQ.data, form])

	const busy = submit.isPending
	const error = form ? ctcRequestFormError(form) : null

	function setLetter<K extends keyof CopyRequestVerificationData>(
		key: K,
		value: CopyRequestVerificationData[K]
	) {
		setForm(current =>
			current ? { ...current, letter: { ...current.letter, [key]: value } } : current
		)
	}

	function setUploads(patch: Partial<CtcSupportingUploads>) {
		setForm(current =>
			current ? { ...current, uploads: { ...current.uploads, ...patch } } : current
		)
	}

	function applySignature() {
		const pad = padRef.current
		const imageDataUrl = pad?.getSignatureData()
		const signatureType = pad?.getSignatureType()
		if (!imageDataUrl || !signatureType || signatureType === "default") {
			toast.error("Draw, type or upload your signature first.")
			return
		}
		setLetter("signature", { imageDataUrl, signatureType })
		setPadHasSignature(false)
	}

	async function handleSubmit() {
		if (!form || !ref) return
		if (ctcRequestFormError(form)) return
		try {
			const result = await submit.mutateAsync(toSubmitCtcRequest(ref, form))
			toast.success(
				`Certified True Copy request ${result.referenceNo} sent to ${document?.enpName ?? "your notary"}.`
			)
			onOpenChange(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit your request."))
		}
	}

	const prefill = prefillQ.data
	const letter = form?.letter

	return (
		<Dialog open={open} disablePointerDismissal onOpenChange={next => !busy && onOpenChange(next)}>
			<DialogContent
				className="flex max-h-[92vh] w-full max-w-[min(100vw-1.5rem,90rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(100vw-2rem,90rem)]"
				showCloseButton={!busy}
			>
				<DialogHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
					<DialogTitle>Request a Certified True Copy</DialogTitle>
					<DialogDescription>
						Your request goes only to {document?.enpName ?? "the notary"}, who notarized this
						document. Complete the Copy Request letter, attach the required files, then e-sign at
						the end.
					</DialogDescription>
				</DialogHeader>

				{!kycVerified ? (
					<p className="text-destructive px-6 pt-3 text-sm" role="alert">
						Complete identity verification on your Profile before submitting this request.
					</p>
				) : null}

				{prefillQ.isError ? (
					<p className="text-destructive px-6 py-6 text-sm" role="alert">
						{getOrpcMutationErrorMessage(prefillQ.error, "This record cannot be requested yet.")}
					</p>
				) : !form || !letter || !prefill ? (
					<div className="flex items-center gap-2 px-6 py-6 text-sm">
						<Spinner className="size-4" /> Loading the record…
					</div>
				) : (
					<div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
						<div className="max-h-[calc(92vh-5.5rem)] space-y-4 overflow-y-auto border-b p-4 lg:border-r lg:border-b-0">
							<p className="text-primary text-sm font-semibold">Request</p>
							<TextField
								id="ctc-date"
								label="Date of Request"
								value={letter.dateOfRequest}
								onChange={v => setLetter("dateOfRequest", v)}
							/>
							<TextField
								id="ctc-party"
								label="Name of Requesting Party"
								value={letter.requestingPartyName}
								onChange={v => setLetter("requestingPartyName", v)}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">Record (from the ENB)</p>
							<TextField
								id="ctc-enp"
								label="Electronic Notary Public (ENP)"
								value={letter.enpName}
								readOnly
							/>
							<TextField
								id="ctc-notarized"
								label="Date of Notarization"
								value={letter.dateOfNotarization}
								readOnly
							/>
							<TextField
								id="ctc-commission"
								label="Electronic Notarial Commission No."
								value={letter.commissionNo}
								readOnly
							/>
							<TextField id="ctc-type" label="Document Type" value={letter.documentType} readOnly />
							<TextField
								id="ctc-principals"
								label="Principal/s"
								value={letter.principals}
								readOnly
							/>
							<TextField
								id="ctc-enf"
								label="Electronic Notarization Facility (ENF)"
								value={letter.enfName}
								readOnly
							/>
							<TextField
								id="ctc-entry"
								label="ENB Doc Entry No."
								value={letter.enbDocEntryNo}
								readOnly
							/>

							<TextField
								id="ctc-purpose"
								label="Purpose of request"
								value={letter.purpose}
								onChange={v => setLetter("purpose", v)}
								placeholder="verification, due diligence, legal proceeding…"
								multiline
							/>
							<TextField
								id="ctc-attachments"
								label="Attachments described"
								value={letter.attachments}
								onChange={v => setLetter("attachments", v)}
								placeholder="valid ID / proof of authority / my copy of the document…"
								multiline
							/>

							<p className="text-primary pt-1 text-sm font-semibold">Contact details</p>
							<TextField
								id="ctc-address"
								label="Address"
								value={letter.address}
								onChange={v => setLetter("address", v)}
								multiline
							/>
							<TextField
								id="ctc-email"
								label="Email Address"
								value={letter.email}
								onChange={v => setLetter("email", v)}
							/>
							<TextField
								id="ctc-contact"
								label="Contact Number"
								value={letter.contactNumber}
								onChange={v => setLetter("contactNumber", v)}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">Supporting files (required)</p>
							<p className="text-muted-foreground -mt-2 text-xs leading-relaxed">
								Used only to confirm your identity and find the record. They are never attached to
								the certified copy.
							</p>
							<SupportingUpload
								id="ctc-valid-id"
								label="Valid ID"
								hint="A government-issued ID of the requesting party."
								notaryId={prefill.enpUserId}
								fileObjectId={form.uploads.validIdFileObjectId}
								onUploaded={id => setUploads({ validIdFileObjectId: id })}
								disabled={busy}
							/>
							<label className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={form.uploads.actingOnBehalf}
									onCheckedChange={checked =>
										setUploads({
											actingOnBehalf: checked === true,
											...(checked === true ? {} : { authorityFileObjectId: null }),
										})
									}
									disabled={busy}
								/>
								<span>I am requesting for another person or an organization.</span>
							</label>
							{form.uploads.actingOnBehalf ? (
								<SupportingUpload
									id="ctc-authority"
									label="Proof of authority"
									hint="Special power of attorney, board resolution, secretary's certificate or similar."
									notaryId={prefill.enpUserId}
									fileObjectId={form.uploads.authorityFileObjectId}
									onUploaded={id => setUploads({ authorityFileObjectId: id })}
									disabled={busy}
								/>
							) : null}
							<SupportingUpload
								id="ctc-own-copy"
								label="Your copy of the document (if you have one)"
								hint="Optional. Helps the notary match the record."
								notaryId={prefill.enpUserId}
								fileObjectId={form.uploads.principalCopyFileObjectId}
								onUploaded={id => setUploads({ principalCopyFileObjectId: id })}
								disabled={busy}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">E-signature</p>
							<p className="text-muted-foreground -mt-2 text-xs leading-relaxed">
								Sign as the requesting party. This is the last step before you submit.
							</p>
							{letter.signature ? (
								<div className="flex items-center justify-between gap-2 rounded-md border p-2">
									{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
									<img
										src={letter.signature.imageDataUrl}
										alt="Your signature"
										className="h-12 w-auto object-contain"
									/>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() => setLetter("signature", null)}
									>
										Sign again
									</Button>
								</div>
							) : (
								<div className="space-y-2">
									<SignaturePad ref={padRef} onSignatureChange={setPadHasSignature} />
									<Button
										type="button"
										size="sm"
										onClick={applySignature}
										disabled={!padHasSignature}
									>
										Use this signature
									</Button>
								</div>
							)}

							{error ? (
								<p className="text-muted-foreground text-xs" role="status">
									Still needed: {error}
								</p>
							) : null}
							<div className="flex flex-wrap justify-end gap-2 pt-2">
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() => onOpenChange(false)}
								>
									Cancel
								</Button>
								<Button
									type="button"
									disabled={busy || !kycVerified || Boolean(error)}
									onClick={() => void handleSubmit()}
								>
									{busy ? "Submitting…" : "Submit request"}
								</Button>
							</div>
						</div>
						<div className="bg-muted/40 dark:bg-muted/20 max-h-[calc(92vh-5.5rem)] overflow-auto p-4">
							<CopyRequestVerificationPreview data={letter} />
						</div>
					</div>
				)}
			</DialogContent>
		</Dialog>
	)
}
