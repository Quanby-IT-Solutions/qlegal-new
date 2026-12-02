"use client"

import * as React from "react"
import { format } from "date-fns"
import { toast } from "sonner"

import {
	buildReproductionRequestLetter,
	REPRODUCTION_PURPOSE_LABELS,
	REPRODUCTION_PURPOSES,
	REPRODUCTION_REQUEST_TYPE_LABELS,
	REPRODUCTION_REQUEST_TYPES,
	REPRODUCTION_SUPPORTING_DOC_LABELS,
	REPRODUCTION_SUPPORTING_DOCS,
	type SignedDocument,
} from "@repo/contracts"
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
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SupportingUpload, TextField } from "@/features/signed/components/request-ctc-dialog"

import {
	useNotarialRecordPrefillQuery,
	useSubmitReproductionRequestMutation,
} from "../api/notarial-record-requests.hooks"
import type { NotarialSupportingUploads } from "../lib/inspection-request-form"
import {
	initialReproductionRequestForm,
	reproductionPreviewFields,
	reproductionRequestFormError,
	toSubmitReproductionRequest,
	type ReproductionRequestFormState,
} from "../lib/reproduction-request-form"
import { NotarialLetterPreview } from "./notarial-letter-preview"
import { CheckList } from "./request-inspection-dialog"

const LETTER_DATE_FORMAT = "MMMM d, yyyy"

/**
 * RON-145 — the principal requests a reproduction, copy or verification of a notarized record
 * (Template B). Section I is filled from the record and locked; the THROUGH line is printed only;
 * the e-signature is the last step. The request goes only to the ENP who notarized the record.
 */
export function RequestReproductionDialog({
	document,
	onOpenChange,
	kycVerified,
	onRequestCertifiedTrueCopy,
}: {
	document: SignedDocument | null
	onOpenChange: (open: boolean) => void
	kycVerified: boolean
	/** Ticking "certified true copy" points here; this dialog never creates a CTC. */
	onRequestCertifiedTrueCopy?: (document: SignedDocument) => void
}) {
	const open = Boolean(document)
	const ref = React.useMemo(
		() =>
			document
				? { appointmentId: document.appointmentId, documentFileId: document.documentFileId }
				: null,
		[document]
	)
	const prefillQ = useNotarialRecordPrefillQuery(ref)
	const submit = useSubmitReproductionRequestMutation()
	const [form, setForm] = React.useState<ReproductionRequestFormState | null>(null)
	const padRef = React.useRef<SignaturePadRef>(null)
	const [padHasSignature, setPadHasSignature] = React.useState(false)

	React.useEffect(() => {
		if (!open) {
			setForm(null)
			return
		}
		if (prefillQ.data && !form) {
			setForm(initialReproductionRequestForm(prefillQ.data, format(new Date(), LETTER_DATE_FORMAT)))
		}
	}, [open, prefillQ.data, form])

	const busy = submit.isPending
	const error = form ? reproductionRequestFormError(form) : null
	const prefill = prefillQ.data

	type Letter = ReproductionRequestFormState["letter"]
	function setLetter(patch: Partial<Letter>) {
		setForm(current =>
			current ? { ...current, letter: { ...current.letter, ...patch } } : current
		)
	}
	function setSignatory(patch: Partial<Letter["signatory"]>) {
		setForm(current =>
			current
				? {
						...current,
						letter: { ...current.letter, signatory: { ...current.letter.signatory, ...patch } },
					}
				: current
		)
	}
	function setUploads(patch: Partial<NotarialSupportingUploads>) {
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
		setForm(current =>
			current ? { ...current, signature: { imageDataUrl, signatureType } } : current
		)
		setPadHasSignature(false)
	}

	async function handleSubmit() {
		if (!form || !ref) return
		if (reproductionRequestFormError(form)) return
		try {
			const result = await submit.mutateAsync(toSubmitReproductionRequest(ref, form))
			toast.success(
				`Reproduction request ${result.referenceNo} sent to ${document?.enpName ?? "your notary"}.`
			)
			onOpenChange(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit your request."))
		}
	}

	const previewDoc = React.useMemo(
		() =>
			form && prefill
				? buildReproductionRequestLetter(reproductionPreviewFields(form, prefill))
				: null,
		[form, prefill]
	)

	const letter = form?.letter

	return (
		<Dialog open={open} disablePointerDismissal onOpenChange={next => !busy && onOpenChange(next)}>
			<DialogContent
				className="flex max-h-[92vh] w-full max-w-[min(100vw-1.5rem,90rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(100vw-2rem,90rem)]"
				showCloseButton={!busy}
			>
				<DialogHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
					<DialogTitle>Request a reproduction, copy or verification</DialogTitle>
					<DialogDescription>
						Your request goes only to {document?.enpName ?? "the notary"}, who notarized this
						document. Complete the request letter, attach your ID, then e-sign at the end.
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
					<div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(18rem,26rem)_minmax(0,1fr)]">
						<div className="max-h-[calc(92vh-5.5rem)] space-y-4 overflow-y-auto border-b p-4 lg:border-b-0 lg:border-r">
							<TextField
								id="rep-date"
								label="Date of Request"
								value={letter.dateOfRequest}
								onChange={v => setLetter({ dateOfRequest: v })}
							/>
							<TextField
								id="rep-party"
								label="Name of Requesting Party"
								value={letter.requestingPartyName}
								onChange={v => setLetter({ requestingPartyName: v })}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">
								I. Details of electronic notarization (from the ENB)
							</p>
							<TextField id="rep-enp" label="ENP" value={prefill.enpName} readOnly />
							<TextField
								id="rep-commission"
								label="ENP Commission Number"
								value={prefill.commissionNo}
								readOnly
							/>
							<TextField
								id="rep-notarized"
								label="Date of Notarization"
								value={prefill.dateOfNotarization}
								readOnly
							/>
							<TextField
								id="rep-title"
								label="Type/Title of Document"
								value={prefill.documentTitle}
								readOnly
							/>
							<TextField
								id="rep-entry"
								label="ENB Doc Entry No."
								value={prefill.enbEntryNo}
								readOnly
							/>
							<TextField
								id="rep-principals"
								label="Name(s) of Principal(s)"
								value={prefill.principals}
								readOnly
							/>

							<p className="text-primary pt-1 text-sm font-semibold">II. Type of request</p>
							<CheckList
								idPrefix="rep-type"
								options={REPRODUCTION_REQUEST_TYPES}
								labels={REPRODUCTION_REQUEST_TYPE_LABELS}
								selected={letter.requestTypes}
								onChange={requestTypes => setLetter({ requestTypes })}
								disabled={busy}
							/>
							{letter.requestTypes.includes("other") ? (
								<TextField
									id="rep-type-other"
									label="Other type of request"
									value={letter.requestTypeOther}
									onChange={v => setLetter({ requestTypeOther: v })}
								/>
							) : null}
							{letter.requestTypes.includes("certified_true_copy") ? (
								<div className="bg-muted/50 space-y-2 rounded-md border p-2.5 text-xs">
									<p>
										A certified true copy has its own request and fee. This request does not create
										one.
									</p>
									{onRequestCertifiedTrueCopy && document ? (
										<Button
											type="button"
											size="sm"
											variant="outline"
											disabled={busy}
											onClick={() => {
												onOpenChange(false)
												onRequestCertifiedTrueCopy(document)
											}}
										>
											Request a Certified True Copy instead
										</Button>
									) : null}
								</div>
							) : null}

							<p className="text-primary pt-1 text-sm font-semibold">III. Purpose of request</p>
							<CheckList
								idPrefix="rep-purpose"
								options={REPRODUCTION_PURPOSES}
								labels={REPRODUCTION_PURPOSE_LABELS}
								selected={letter.purposes}
								onChange={purposes => setLetter({ purposes })}
								disabled={busy}
							/>
							{letter.purposes.includes("other") ? (
								<TextField
									id="rep-purpose-other"
									label="Other purpose"
									value={letter.purposeOther}
									onChange={v => setLetter({ purposeOther: v })}
								/>
							) : null}
							<TextField
								id="rep-explanation"
								label="Additional explanation"
								value={letter.purposeExplanation}
								onChange={v => setLetter({ purposeExplanation: v })}
								multiline
							/>

							<p className="text-primary pt-1 text-sm font-semibold">V. Supporting documents</p>
							<CheckList
								idPrefix="rep-docs"
								options={REPRODUCTION_SUPPORTING_DOCS}
								labels={REPRODUCTION_SUPPORTING_DOC_LABELS}
								selected={letter.supportingDocs}
								onChange={supportingDocs => setLetter({ supportingDocs })}
								disabled={busy}
							/>
							{letter.supportingDocs.includes("other") ? (
								<TextField
									id="rep-docs-other"
									label="Other supporting document"
									value={letter.supportingDocsOther}
									onChange={v => setLetter({ supportingDocsOther: v })}
								/>
							) : null}
							<SupportingUpload
								id="rep-valid-id"
								label="Valid government ID (required)"
								hint="Used only to confirm your identity."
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
									id="rep-authority"
									label="Authorization letter/SPA"
									hint="Required when acting for another person or an organization."
									notaryId={prefill.enpUserId}
									fileObjectId={form.uploads.authorityFileObjectId}
									onUploaded={id => setUploads({ authorityFileObjectId: id })}
									disabled={busy}
								/>
							) : null}
							<SupportingUpload
								id="rep-other-doc"
								label="Other supporting document (optional)"
								hint="A copy of the document subject to verification, or proof of legitimate interest."
								notaryId={prefill.enpUserId}
								fileObjectId={form.uploads.otherFileObjectId}
								onUploaded={id => setUploads({ otherFileObjectId: id })}
								disabled={busy}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">Declaration</p>
							<label className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={letter.declarationAccepted}
									onCheckedChange={checked => setLetter({ declarationAccepted: checked === true })}
									disabled={busy}
								/>
								<span>
									The information is true, and the records will be used solely for the lawful
									purpose stated, in accordance with RA 10173 (Data Privacy Act of 2012).
								</span>
							</label>

							<p className="text-primary pt-1 text-sm font-semibold">Signature block</p>
							<TextField
								id="rep-address"
								label="Address"
								value={letter.signatory.address}
								onChange={v => setSignatory({ address: v })}
								multiline
							/>
							<TextField
								id="rep-email"
								label="Email"
								value={letter.signatory.email}
								onChange={v => setSignatory({ email: v })}
							/>
							<TextField
								id="rep-contact"
								label="Contact Number"
								value={letter.signatory.contactNumber}
								onChange={v => setSignatory({ contactNumber: v })}
							/>
							<TextField
								id="rep-relationship"
								label="Relationship to the Principal (if applicable)"
								value={letter.signatory.relationshipToPrincipal}
								onChange={v => setSignatory({ relationshipToPrincipal: v })}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">E-signature</p>
							<p className="text-muted-foreground -mt-2 text-xs leading-relaxed">
								Sign as the requesting party. This is the last step before you submit.
							</p>
							{form.signature ? (
								<div className="flex items-center justify-between gap-2 rounded-md border p-2">
									{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
									<img
										src={form.signature.imageDataUrl}
										alt="Your signature"
										className="h-12 w-auto object-contain"
									/>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() =>
											setForm(current => (current ? { ...current, signature: null } : current))
										}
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
							{previewDoc ? (
								<NotarialLetterPreview
									document={previewDoc}
									signatureImageDataUrl={form.signature?.imageDataUrl ?? null}
								/>
							) : null}
						</div>
					</div>
				)}
			</DialogContent>
		</Dialog>
	)
}
