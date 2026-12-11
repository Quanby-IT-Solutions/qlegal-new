import { notarialActRequiresUnsigned, type DocumentNotarizationMode } from "@repo/contracts"

import {
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	notarizationDocumentDetailsFieldErrors,
	validateNotarizationAppointment,
	type NotarizationDocumentDetails,
} from "./notarization-request-details"
import {
	firstVisibleSignerIndex,
	signerDisplayNumber,
	signerUsesRen,
	validateUploadDocumentDraft,
	type UploadDocumentDraft,
} from "./upload-document-draft"

/**
 * Guided upload (NEXT_PUBLIC_GUIDED_UPLOAD): the ordered list of required fields the guide walks.
 * Pure derivation from the form's existing state and validators. It never changes the form.
 * `anchor` is the value of the `data-guide-field` attribute on that field's wrapper.
 */
export type GuidedWizard = "request" | "details"

/**
 * - `choice`: advances when the value changes (radio picks).
 * - `select`: like `choice`, but the "Others" branch needs its name, so it uses Enter / Continue / blur.
 * - `text`: Enter, Continue, or leaving the field when valid. Never per keystroke.
 * - `confirm`: prefilled or defaulted. Needs an explicit Continue (or Enter).
 * - `auto`: advances by itself once valid (file uploaded, mobile saved, notary picked, slot picked).
 * - `next`: the "Next: Document details" button.
 */
export type GuidedKind = "choice" | "select" | "text" | "confirm" | "auto" | "next"

export interface GuidedStep {
	id: string
	wizard: GuidedWizard
	label: string
	hint: string
	kind: GuidedKind
	valid: boolean
	/** The guide bar offers a Continue button. */
	canContinue: boolean
	/** A valid value may be prefilled/defaulted, so it needs a deliberate confirm after Resume. */
	prefilled: boolean
	anchor: string
	/** Index of the uploaded document this step belongs to (multi-document). */
	docIndex?: number
	/** Value that, when it changes while the step is current, advances the guide. */
	autoKey?: string
	/** Confirming this id (the per-document autofill confirm) completes this step too. */
	coveredBy?: string
}

export interface GuidedDocInput {
	fileObjectId: string
	info: NotarizationDocumentDetails
	draft: UploadDocumentDraft
}

export interface DeriveGuidedStepsInput {
	needsPhone: boolean
	needsNotary: boolean
	notaryPicked: boolean
	/** ENP / on-behalf: walk “pick a client” before files. */
	needsClient?: boolean
	clientPicked?: boolean
	fileCount: number
	uploading: boolean
	needsOfflineSlot: boolean
	offlineSlotPicked: boolean
	docs: readonly GuidedDocInput[]
	lockedMode: DocumentNotarizationMode | null
	uploaderEmail: string | null | undefined
	autofillAllDocuments: boolean
	scheduledAt: string
	/** Client upload shows the limit choice; on-behalf ENP upload does not. Default true. */
	includeLimit?: boolean
	/** Client details step has appointment; on-behalf does not. Default true. */
	includeAppointment?: boolean
	/** ENP upload-for-client: walk session mode between client and files. Default false. */
	includeSessionMode?: boolean
	/**
	 * Client upload: the notary picks the notarial act and document type on the quote, so the
	 * guide skips them and asks for the number of signers. Default false.
	 */
	clientMinimal?: boolean
}

const FIELD_HINT_PICK = "Pick an option"

function docSteps(
	doc: GuidedDocInput,
	index: number,
	total: number,
	lockedMode: DocumentNotarizationMode | null,
	uploaderEmail: string | null | undefined,
	clientMinimal = false
): GuidedStep[] {
	const steps: GuidedStep[] = []
	const { info, draft } = doc
	const f = doc.fileObjectId
	const prefix = total > 1 ? `Document ${index + 1}: ` : ""
	const mustBeUnsigned = clientMinimal ? false : notarialActRequiresUnsigned(info.notarizationType)
	const infoErr = notarizationDocumentDetailsFieldErrors(info, {
		requireDocumentType: !clientMinimal,
	})
	const draftErr = validateUploadDocumentDraft(draft, {
		uploaderEmail,
		requireUnsigned: mustBeUnsigned,
		signerCountWording: clientMinimal,
	})
	const key = `d${index}`
	const add = (
		step: Omit<GuidedStep, "wizard" | "docIndex" | "prefilled"> & { prefilled?: boolean }
	) => steps.push({ wizard: "details", docIndex: index, prefilled: false, ...step })

	if (!clientMinimal) {
		add({
			id: `${f}:act`,
			label: `${prefix}Notarial act`,
			hint: "Acknowledgment is preselected: confirm or change it",
			kind: "confirm",
			valid: true,
			canContinue: true,
			prefilled: true,
			anchor: `${key}-act`,
		})
		add({
			id: `${f}:doc-type`,
			label: `${prefix}Select Document Type`,
			hint: "Pick a type from the list",
			kind: "select",
			valid: !infoErr.documentTypeSelection && !infoErr.customDocumentType,
			canContinue: true,
			anchor: `${key}-doc-type`,
			autoKey:
				info.documentTypeSelection &&
				info.documentTypeSelection !== NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE
					? info.documentTypeSelection
					: undefined,
		})
	}
	add({
		id: `${f}:purpose`,
		label: `${prefix}Purpose of notarization`,
		hint: "Type it, then press Enter or Continue",
		kind: "text",
		valid: !infoErr.purposeOfNotarization,
		canContinue: true,
		anchor: `${key}-purpose`,
	})
	add({
		id: `${f}:party`,
		label: clientMinimal ? `${prefix}Number of signers` : `${prefix}Who signs this document?`,
		hint: clientMinimal ? "Set how many people sign this document" : FIELD_HINT_PICK,
		kind: "choice",
		valid: !draftErr.partyType,
		canContinue: false,
		anchor: `${key}-party`,
		autoKey: draft.partyType ?? undefined,
	})
	if (!draft.partyType) return steps
	if (!lockedMode) {
		add({
			id: `${f}:mode`,
			label: `${prefix}How will you meet the notary?`,
			hint: FIELD_HINT_PICK,
			kind: "choice",
			valid: !draftErr.mode,
			canContinue: false,
			anchor: `${key}-mode`,
			autoKey: draft.mode ?? undefined,
		})
	}
	const multiple = draft.partyType === "multiple"
	const signers = multiple ? draft.signers : draft.signers.slice(0, 1)
	if (clientMinimal && !mustBeUnsigned) {
		// Client upload asks "already signed?" once for the document, before the signer rows.
		const first = signers[Math.max(0, firstVisibleSignerIndex(draft))]
		const signingAt = (field: string) =>
			draftErr[`signers.${Math.max(0, firstVisibleSignerIndex(draft))}.${field}`]
		add({
			id: `${f}:signed`,
			label: `${prefix}Already signed?`,
			hint: FIELD_HINT_PICK,
			kind: "choice",
			valid: !signingAt("signingType"),
			canContinue: false,
			anchor: `${key}-signed`,
			autoKey: first?.signingType ?? undefined,
		})
		if (first?.signingType === "pre_signed") {
			add({
				id: `${f}:signed-details`,
				label: `${prefix}Date and place signed`,
				hint: "Fill both, then press Enter or Continue",
				kind: "text",
				valid: !signingAt("signedAt") && !signingAt("signedLocation"),
				canContinue: true,
				anchor: `${key}-signed-details`,
			})
		}
	}
	signers.forEach((signer, i) => {
		// "I am not a signer": the uploader has no signer steps.
		if (signer.isUploader && draft.uploaderNotSigner) return
		const who = signer.isUploader ? "You" : `Signer ${signerDisplayNumber(draft, i)}`
		const at = (field: string) => draftErr[`signers.${i}.${field}`]
		const a = (field: string) => `${key}-s${i}-${field}`
		const id = (field: string) => `${f}:s${i}-${field}`
		// QUA-762: email is the first field on an added signer's card.
		if (!signer.isUploader) {
			add({
				id: id("email"),
				label: `${prefix}${who}: email`,
				hint: "Search their account or type their email, then press Enter or Continue",
				kind: "text",
				valid: !at("email"),
				canContinue: true,
				anchor: a("email"),
			})
		}
		add({
			id: id("name"),
			label: `${prefix}${signer.isUploader ? "Your full legal name" : `${who}: full legal name`}`,
			hint: signer.isUploader
				? "Check the name, then press Continue"
				: "Type the name, then press Continue",
			kind: signer.isUploader ? "confirm" : "text",
			valid: !at("firstName") && !at("lastName"),
			canContinue: true,
			prefilled: signer.isUploader,
			anchor: a("name"),
		})
		if (!signer.isUploader && !clientMinimal) {
			add({
				id: id("role"),
				label: `${prefix}${who}: role`,
				hint: FIELD_HINT_PICK,
				kind: "choice",
				valid: !at("role"),
				canContinue: false,
				anchor: a("role"),
				autoKey: signer.role ?? undefined,
			})
		}
		if (!clientMinimal && signer.role === "client" && !signerUsesRen(draft, signer)) {
			add({
				id: id("capacity"),
				label: `${prefix}${who}: ${signer.isUploader ? "who are you signing for" : "who they are signing for"}`,
				hint: FIELD_HINT_PICK,
				kind: "choice",
				valid: !at("capacity"),
				canContinue: false,
				anchor: a("capacity"),
				autoKey: signer.capacity ?? undefined,
			})
		}
		if (!mustBeUnsigned && !clientMinimal) {
			add({
				id: id("signed"),
				label: `${prefix}${who}: already signed?`,
				hint: FIELD_HINT_PICK,
				kind: "choice",
				valid: !at("signingType"),
				canContinue: false,
				anchor: a("signed"),
				autoKey: signer.signingType ?? undefined,
			})
			if (signer.signingType === "pre_signed") {
				add({
					id: id("signed-details"),
					label: `${prefix}${who}: date and place signed`,
					hint: "Fill both, then press Enter or Continue",
					kind: "text",
					valid: !at("signedAt") && !at("signedLocation"),
					canContinue: true,
					anchor: a("signed-details"),
				})
			}
		}
		if (multiple && draft.mode === "hybrid") {
			add({
				id: id("method"),
				label: `${prefix}${who}: how they join`,
				hint: FIELD_HINT_PICK,
				kind: "choice",
				valid: !at("method"),
				canContinue: false,
				anchor: a("method"),
				autoKey: signer.method ?? undefined,
			})
		}
	})
	return steps
}

export function deriveGuidedSteps(input: DeriveGuidedStepsInput): GuidedStep[] {
	const steps: GuidedStep[] = []
	const request = (
		step: Omit<GuidedStep, "wizard" | "prefilled"> & { prefilled?: boolean }
	): number => steps.push({ wizard: "request", prefilled: false, ...step })

	if (input.needsPhone) {
		request({
			id: "phone",
			label: "Your mobile number",
			hint: "Enter it and press Save mobile number",
			kind: "auto",
			valid: false,
			canContinue: false,
			anchor: "phone",
		})
	}
	if (input.needsNotary) {
		request({
			id: "notary",
			label: "Choose your firm's notary",
			hint: "Pick a notary from the list",
			kind: "auto",
			valid: input.notaryPicked,
			canContinue: false,
			anchor: "notary",
		})
	}
	if (input.needsClient) {
		request({
			id: "client",
			label: "Choose the client",
			hint: "Search and pick who this upload is for",
			kind: "auto",
			valid: Boolean(input.clientPicked),
			canContinue: false,
			anchor: "client",
		})
	}
	if (input.includeSessionMode) {
		request({
			id: "session-mode",
			label: "Choose the session mode",
			hint: "Pick remote, in person, or hybrid",
			kind: "confirm",
			valid: true,
			canContinue: true,
			prefilled: true,
			anchor: "session-mode",
		})
	}
	const filesReady = input.fileCount > 0 && !input.uploading
	request({
		id: "files",
		label: "Attach your document",
		hint: "Add a PDF, Word or image file",
		kind: "auto",
		valid: filesReady,
		canContinue: false,
		anchor: "files",
	})
	if (input.includeLimit !== false) {
		request({
			id: "limit",
			label: "Upload limit for this request",
			hint: "Pick 25 MB or 50 MB, or keep the included 25 MB",
			kind: "choice",
			valid: true,
			canContinue: true,
			prefilled: true,
			anchor: "limit",
		})
	}
	request({
		id: "next",
		label: "Continue to Document details",
		hint: "Press “Next: Document details”",
		kind: "next",
		valid: filesReady,
		canContinue: false,
		anchor: "next",
	})

	if (input.needsOfflineSlot) {
		steps.push({
			id: "offline-slot",
			wizard: "details",
			label: "Pick a time with your firm's notary",
			hint: "Choose one of the open times",
			kind: "auto",
			valid: input.offlineSlotPicked,
			canContinue: false,
			prefilled: false,
			anchor: "offline-slot",
		})
	}

	const perDoc = input.docs.map((doc, index) =>
		docSteps(
			doc,
			index,
			input.docs.length,
			input.lockedMode,
			input.uploaderEmail,
			input.clientMinimal ?? false
		)
	)
	perDoc.forEach((docList, index) => {
		const doc = input.docs[index]!
		const autofillId = `${doc.fileObjectId}:autofilled`
		if (
			input.autofillAllDocuments &&
			index > 0 &&
			docList.length > 0 &&
			docList.every(step => step.valid)
		) {
			// Autofilled and already valid: one confirm for the whole document instead of re-walking it.
			steps.push({
				id: autofillId,
				wizard: "details",
				label: `Document ${index + 1}: check the autofilled details`,
				hint: "Autofill copied the first document's answers here. Check them, then press Continue",
				kind: "confirm",
				valid: true,
				canContinue: true,
				prefilled: true,
				anchor: `d${index}`,
				docIndex: index,
			})
			return
		}
		for (const step of docList) {
			steps.push(
				index > 0 && input.autofillAllDocuments ? { ...step, coveredBy: autofillId } : step
			)
		}
	})

	if (input.includeAppointment !== false) {
		const scheduledAt = input.scheduledAt?.trim() ?? ""
		steps.push({
			id: "appointment",
			wizard: "details",
			label: "Appointment time",
			hint: "Pick the date and time, then press Enter or Continue",
			kind: "text",
			valid: validateNotarizationAppointment(scheduledAt).valid,
			canContinue: true,
			prefilled: Boolean(scheduledAt),
			anchor: "appointment",
		})
	}
	return steps
}
