"use client"

import * as React from "react"
import { format } from "date-fns"
import { toast } from "sonner"

import {
	buildInspectionRequestLetter,
	COMMUNICATION_METHOD_LABELS,
	COMMUNICATION_METHODS,
	INSPECTION_ARRANGEMENT_LABELS,
	INSPECTION_ARRANGEMENTS,
	INSPECTION_NATURE_LABELS,
	INSPECTION_NATURE_OPTIONS,
	INSPECTION_PURPOSE_LABELS,
	INSPECTION_PURPOSES,
	INSPECTION_SUPPORTING_DOC_LABELS,
	INSPECTION_SUPPORTING_DOCS,
	NOTARIZATION_MODE_LABELS,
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
	useSubmitInspectionRequestMutation,
} from "../api/notarial-record-requests.hooks"
import {
	initialInspectionRequestForm,
	inspectionPreviewFields,
	inspectionRequestFormError,
	toSubmitInspectionRequest,
	type InspectionRequestFormState,
	type NotarialSupportingUploads,
} from "../lib/inspection-request-form"
import { NotarialLetterPreview } from "./notarial-letter-preview"

const LETTER_DATE_FORMAT = "MMMM d, yyyy"

function toggle<T>(list: readonly T[], value: T, on: boolean): T[] {
	const without = list.filter(item => item !== value)
	return on ? [...without, value] : without
}

export function CheckList<T extends string>({
	idPrefix,
	options,
	labels,
	selected,
	onChange,
	disabled,
}: {
	idPrefix: string
	options: readonly T[]
	labels: Record<T, string>
	selected: readonly T[]
	onChange: (next: T[]) => void
	disabled?: boolean
}) {
	return (
		<div className="space-y-1.5">
			{options.map(option => (
				<label
					key={option}
					htmlFor={`${idPrefix}-${option}`}
					className="flex items-start gap-2 text-xs"
				>
					<Checkbox
						id={`${idPrefix}-${option}`}
						checked={selected.includes(option)}
						onCheckedChange={checked => onChange(toggle(selected, option, checked === true))}
						disabled={disabled}
					/>
					<span>{labels[option]}</span>
				</label>
			))}
		</div>
	)
}

/**
 * RON-144 — the principal requests a scheduled inspection of a notarized record (Template A,
 * "Third-Party Request for Scheduled Inspection"). Section II is filled from the record and
 * locked; supporting files are attached; the e-signature is the last step. The request goes only
 * to the ENP who notarized the record.
 */
export function RequestInspectionDialog({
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
	const submit = useSubmitInspectionRequestMutation()
	const [form, setForm] = React.useState<InspectionRequestFormState | null>(null)
	const padRef = React.useRef<SignaturePadRef>(null)
	const [padHasSignature, setPadHasSignature] = React.useState(false)

	React.useEffect(() => {
		if (!open) {
			setForm(null)
			return
		}
		if (prefillQ.data && !form) {
			setForm(initialInspectionRequestForm(prefillQ.data, format(new Date(), LETTER_DATE_FORMAT)))
		}
	}, [open, prefillQ.data, form])

	const busy = submit.isPending
	const error = form ? inspectionRequestFormError(form) : null
	const prefill = prefillQ.data

	type Letter = InspectionRequestFormState["letter"]
	function setLetter(patch: Partial<Letter>) {
		setForm(current =>
			current ? { ...current, letter: { ...current.letter, ...patch } } : current
		)
	}
	function setRequester(patch: Partial<Letter["requester"]>) {
		setForm(current =>
			current
				? {
						...current,
						letter: { ...current.letter, requester: { ...current.letter.requester, ...patch } },
					}
				: current
		)
	}
	function setAppointment(patch: Partial<Letter["appointment"]>) {
		setForm(current =>
			current
				? {
						...current,
						letter: {
							...current.letter,
							appointment: { ...current.letter.appointment, ...patch },
						},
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
		if (inspectionRequestFormError(form)) return
		try {
			const result = await submit.mutateAsync(toSubmitInspectionRequest(ref, form))
			toast.success(
				`Inspection request ${result.referenceNo} sent to ${document?.enpName ?? "your notary"}.`
			)
			onOpenChange(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit your request."))
		}
	}

	const previewDoc = React.useMemo(
		() =>
			form && prefill ? buildInspectionRequestLetter(inspectionPreviewFields(form, prefill)) : null,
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
					<DialogTitle>Request an inspection</DialogTitle>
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
								id="ins-date"
								label="Date of Request"
								value={letter.dateOfRequest}
								onChange={v => setLetter({ dateOfRequest: v })}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">
								I. Requesting party information
							</p>
							<TextField
								id="ins-name"
								label="Full Name"
								value={letter.requester.fullName}
								onChange={v => setRequester({ fullName: v })}
							/>
							<TextField
								id="ins-position"
								label="Position / Designation (if applicable)"
								value={letter.requester.position}
								onChange={v => setRequester({ position: v })}
							/>
							<TextField
								id="ins-company"
								label="Company / Organization (if applicable)"
								value={letter.requester.company}
								onChange={v => setRequester({ company: v })}
							/>
							<TextField
								id="ins-address"
								label="Complete Address"
								value={letter.requester.address}
								onChange={v => setRequester({ address: v })}
								multiline
							/>
							<TextField
								id="ins-email"
								label="Email Address"
								value={letter.requester.email}
								onChange={v => setRequester({ email: v })}
							/>
							<TextField
								id="ins-contact"
								label="Contact Number"
								value={letter.requester.contactNo}
								onChange={v => setRequester({ contactNo: v })}
							/>
							<TextField
								id="ins-id-type"
								label="Government-Issued ID Presented"
								value={letter.requester.governmentIdType}
								onChange={v => setRequester({ governmentIdType: v })}
								placeholder="Passport, driver's license, UMID…"
							/>
							<TextField
								id="ins-id-no"
								label="ID Number"
								value={letter.requester.governmentIdNo}
								onChange={v => setRequester({ governmentIdNo: v })}
							/>
							<TextField
								id="ins-relationship"
								label="Relationship to the Principal / Document (if any)"
								value={letter.requester.relationshipToPrincipal}
								onChange={v => setRequester({ relationshipToPrincipal: v })}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">
								II. Details of the notarial record (from the ENB)
							</p>
							<TextField id="ins-enp" label="Name of ENP" value={prefill.enpName} readOnly />
							<TextField
								id="ins-commission"
								label="Electronic Notarial Commission No."
								value={prefill.commissionNo}
								readOnly
							/>
							<TextField id="ins-enf" label="Name of ENF" value={prefill.enfName} readOnly />
							<TextField
								id="ins-notarized"
								label="Date of Notarization"
								value={prefill.dateOfNotarization}
								readOnly
							/>
							<TextField
								id="ins-doc-type"
								label="Type of Document"
								value={prefill.documentType}
								readOnly
							/>
							<TextField
								id="ins-doc-title"
								label="Title / Description of Document"
								value={prefill.documentTitle}
								readOnly
							/>
							<TextField
								id="ins-principals"
								label="Name(s) of Principal(s)"
								value={prefill.principals}
								readOnly
							/>
							<TextField
								id="ins-witnesses"
								label="Name(s) of Witness(es), if any"
								value={prefill.witnesses}
								readOnly
							/>
							<TextField id="ins-entry" label="ENB Entry No." value={prefill.enbEntryNo} readOnly />
							<TextField
								id="ins-mode"
								label="Mode of Notarization"
								value={NOTARIZATION_MODE_LABELS[prefill.mode]}
								readOnly
							/>

							<p className="text-primary pt-1 text-sm font-semibold">III. Nature of request</p>
							<CheckList
								idPrefix="ins-nature"
								options={INSPECTION_NATURE_OPTIONS}
								labels={INSPECTION_NATURE_LABELS}
								selected={letter.nature}
								onChange={nature => setLetter({ nature })}
								disabled={busy}
							/>
							{letter.nature.includes("certified_true_copy") ? (
								<div className="bg-muted/50 space-y-2 rounded-md border p-2.5 text-xs">
									<p>
										A certified true copy has its own request and fee. This inspection request does
										not create one.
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

							<p className="text-primary pt-1 text-sm font-semibold">
								IV. Preferred inspection arrangement
							</p>
							<div className="space-y-1.5" role="radiogroup" aria-label="Preferred arrangement">
								{INSPECTION_ARRANGEMENTS.map(option => (
									<label key={option} className="flex items-center gap-2 text-xs">
										<input
											type="radio"
											name="ins-arrangement"
											value={option}
											checked={letter.appointment.arrangement === option}
											onChange={() => setAppointment({ arrangement: option })}
											disabled={busy}
										/>
										<span>{INSPECTION_ARRANGEMENT_LABELS[option]}</span>
									</label>
								))}
							</div>
							<TextField
								id="ins-preferred"
								label="Preferred Date and Time"
								value={letter.appointment.preferredDateTime}
								onChange={v => setAppointment({ preferredDateTime: v })}
								placeholder="December 3, 2026, 10:00 AM"
							/>
							<TextField
								id="ins-alternative"
								label="Alternative Date and Time"
								value={letter.appointment.alternativeDateTime}
								onChange={v => setAppointment({ alternativeDateTime: v })}
							/>
							<TextField
								id="ins-location"
								label="Preferred Location (for physical inspection)"
								value={letter.appointment.preferredLocation}
								onChange={v => setAppointment({ preferredLocation: v })}
							/>
							<p className="text-xs font-medium">Preferred Communication Method</p>
							<CheckList
								idPrefix="ins-comm"
								options={COMMUNICATION_METHODS}
								labels={COMMUNICATION_METHOD_LABELS}
								selected={letter.appointment.communication}
								onChange={communication => setAppointment({ communication })}
								disabled={busy}
							/>
							{letter.appointment.communication.includes("other") ? (
								<TextField
									id="ins-comm-other"
									label="Other communication method"
									value={letter.appointment.communicationOther}
									onChange={v => setAppointment({ communicationOther: v })}
								/>
							) : null}

							<p className="text-primary pt-1 text-sm font-semibold">V. Purpose and lawful basis</p>
							<CheckList
								idPrefix="ins-purpose"
								options={INSPECTION_PURPOSES}
								labels={INSPECTION_PURPOSE_LABELS}
								selected={letter.purposes}
								onChange={purposes => setLetter({ purposes })}
								disabled={busy}
							/>
							{letter.purposes.includes("other") ? (
								<TextField
									id="ins-purpose-other"
									label="Other purpose"
									value={letter.purposeOther}
									onChange={v => setLetter({ purposeOther: v })}
								/>
							) : null}
							<TextField
								id="ins-explanation"
								label="Brief explanation of the purpose"
								value={letter.purposeExplanation}
								onChange={v => setLetter({ purposeExplanation: v })}
								multiline
							/>

							<p className="text-primary pt-1 text-sm font-semibold">VI. Declaration</p>
							<label className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={letter.declarationAccepted}
									onCheckedChange={checked => setLetter({ declarationAccepted: checked === true })}
									disabled={busy}
								/>
								<span>
									I certify that the information above is true and correct, that this request is
									made for a lawful purpose, and that I will use the record only for that purpose.
								</span>
							</label>

							<p className="text-primary pt-1 text-sm font-semibold">VII. Supporting documents</p>
							<CheckList
								idPrefix="ins-docs"
								options={INSPECTION_SUPPORTING_DOCS}
								labels={INSPECTION_SUPPORTING_DOC_LABELS}
								selected={letter.supportingDocs}
								onChange={supportingDocs => setLetter({ supportingDocs })}
								disabled={busy}
							/>
							{letter.supportingDocs.includes("other") ? (
								<TextField
									id="ins-docs-other"
									label="Other supporting document"
									value={letter.supportingDocsOther}
									onChange={v => setLetter({ supportingDocsOther: v })}
								/>
							) : null}
							<SupportingUpload
								id="ins-valid-id"
								label="Valid government-issued ID (required)"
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
									id="ins-authority"
									label="Authorization letter or SPA"
									hint="Required when acting for another person or an organization."
									notaryId={prefill.enpUserId}
									fileObjectId={form.uploads.authorityFileObjectId}
									onUploaded={id => setUploads({ authorityFileObjectId: id })}
									disabled={busy}
								/>
							) : null}
							<SupportingUpload
								id="ins-other-doc"
								label="Other supporting document (optional)"
								hint="Proof of legitimate interest, or a document identifying the ENB entry."
								notaryId={prefill.enpUserId}
								fileObjectId={form.uploads.otherFileObjectId}
								onUploaded={id => setUploads({ otherFileObjectId: id })}
								disabled={busy}
							/>

							<p className="text-primary pt-1 text-sm font-semibold">
								VIII. Request and undertaking
							</p>
							<label className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={letter.undertakingAccepted}
									onCheckedChange={checked => setLetter({ undertakingAccepted: checked === true })}
									disabled={busy}
								/>
								<span>
									I request a scheduled inspection of the record above and undertake to follow the
									ENP&apos;s instructions, keep the record confidential, and not alter, copy or
									record it except as allowed.
								</span>
							</label>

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
