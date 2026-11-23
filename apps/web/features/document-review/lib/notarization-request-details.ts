import {
	findSharedDocumentType,
	persistedFieldsForSharedDocumentType,
	PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
	PH_NOTARIAL_DOCUMENT_TYPE_LABELS,
	PhNotarialDocumentTypeEnum,
	SHARED_DOCUMENT_TYPES,
	type Appointment,
	type CtcRequestLetterInput,
	type PhNotarialDocumentType,
} from "@repo/contracts"

import { isPastDateTimeLocal, PAST_APPOINTMENT_ERROR } from "@/core/lib/manila-date-bounds"
import type { CopyRequestVerificationData } from "@/features/legal-templates/types"

import { NOTARIAL_ACT_TYPE_OPTIONS, NOTARIAL_REQUEST_TYPE_OPTIONS } from "./notarial-category"

/** Free-text name stored when the client chooses Other. */
export const NOTARIZATION_DOCUMENT_TYPE_OTHER_MAX_LENGTH = PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH

/** Purpose and instrument category for one attached file. */
export interface NotarizationDocumentDetails {
	purposeOfNotarization: string
	/**
	 * A shared catalog name (same list as ENP Send quote), `other`, or empty
	 * before the client chooses. A legacy PH category key from an older draft
	 * is still accepted. `other` reveals the free-text name.
	 */
	documentTypeSelection: string
	/** Free-text instrument name. Used only when Other is selected. */
	customDocumentType: string
	/** Notarial act or request the client selected for this file. */
	notarizationType: Appointment["notarizationType"]
	/** Certified True Copy only (RON-127): the Copy Request letter and the principal's e-signature. */
	copyRequest?: CopyRequestVerificationData
}

export const COPY_REQUEST_INCOMPLETE_MESSAGE =
	"Fill out the Copy Request letter (date, requesting party, purpose) and e-sign it."

/** Missing pieces of a CTC Copy Request letter, or null when it can be submitted. */
export function copyRequestLetterError(
	value: Pick<NotarizationDocumentDetails, "notarizationType" | "copyRequest">
): string | null {
	if (value.notarizationType !== "copy_certification") return null
	const letter = value.copyRequest
	if (
		!letter?.dateOfRequest.trim() ||
		!letter.requestingPartyName.trim() ||
		!letter.purpose.trim() ||
		!letter.signature?.imageDataUrl
	) {
		return COPY_REQUEST_INCOMPLETE_MESSAGE
	}
	return null
}

/** Contract payload for a signed letter; undefined unless the document is a complete CTC. */
export function copyRequestLetterPayload(
	value: Pick<NotarizationDocumentDetails, "notarizationType" | "copyRequest">
): CtcRequestLetterInput | undefined {
	if (copyRequestLetterError(value) !== null || value.notarizationType !== "copy_certification") {
		return undefined
	}
	const { signature, ...fields } = value.copyRequest!
	return { ...fields, signature: signature! }
}

export interface NotarizationRequestDetails extends NotarizationDocumentDetails {
	scheduledNotarizationAt: string
}

export interface PersistedNotarizationDocumentType {
	phDocumentType: PhNotarialDocumentType
	documentType: string
	documentTypeOther?: string
}

export function createInitialNotarizationDocumentDetails(): NotarizationDocumentDetails {
	return {
		purposeOfNotarization: "",
		documentTypeSelection: "",
		customDocumentType: "",
		notarizationType: "acknowledgment",
	}
}

export function createInitialNotarizationRequestDetails(): NotarizationRequestDetails {
	return {
		...createInitialNotarizationDocumentDetails(),
		scheduledNotarizationAt: "",
	}
}

/** Value used for Others in the client Document Type picker. */
export const NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE = "other"

/** Shared catalog options plus Others: the same names the ENP Send quote modal shows. */
export const NOTARIZATION_DOCUMENT_TYPE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
	...SHARED_DOCUMENT_TYPES.map(t => ({ value: t.name, label: t.name })),
	{ value: NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE, label: "Others" },
]

/**
 * Options for one picker. A legacy broad category or a removed catalog name
 * stays visible (with its old label) so the field never blanks out.
 */
export function notarizationDocumentTypeOptionsFor(
	selection: string
): ReadonlyArray<{ value: string; label: string }> {
	const trimmed = selection.trim()
	const legacy = legacyCategory(trimmed)
	if (legacy && legacy !== "other") {
		return [
			...NOTARIZATION_DOCUMENT_TYPE_OPTIONS.slice(0, -1),
			{ value: legacy, label: PH_NOTARIAL_DOCUMENT_TYPE_LABELS[legacy] },
			...NOTARIZATION_DOCUMENT_TYPE_OPTIONS.slice(-1),
		]
	}
	if (
		trimmed &&
		trimmed !== NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE &&
		!NOTARIZATION_DOCUMENT_TYPE_OPTIONS.some(option => option.value === trimmed)
	) {
		return [
			...NOTARIZATION_DOCUMENT_TYPE_OPTIONS.slice(0, -1),
			{ value: trimmed, label: trimmed },
			...NOTARIZATION_DOCUMENT_TYPE_OPTIONS.slice(-1),
		]
	}
	return NOTARIZATION_DOCUMENT_TYPE_OPTIONS
}

function legacyCategory(selection: string): PhNotarialDocumentType | null {
	const parsed = PhNotarialDocumentTypeEnum.safeParse(selection)
	return parsed.success ? parsed.data : null
}

/** Human-readable instrument name stored as `document_type`. Never the raw category key. */
export function resolveNotarizationDocumentType(value: NotarizationDocumentDetails): string {
	return resolvePersistedNotarizationDocumentType(value)?.documentType ?? ""
}

/** Category plus the columns the upload API persists on the document row. */
export function resolvePersistedNotarizationDocumentType(
	value: NotarizationDocumentDetails
): PersistedNotarizationDocumentType | null {
	const selection = value.documentTypeSelection.trim()
	if (!selection) return null
	if (selection === NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE) {
		const documentTypeOther = value.customDocumentType.trim()
		if (!documentTypeOther) return null
		const shared = persistedFieldsForSharedDocumentType(documentTypeOther)
		if (shared) return shared
		return { phDocumentType: "other", documentType: documentTypeOther, documentTypeOther }
	}
	const shared = persistedFieldsForSharedDocumentType(selection)
	if (shared) return shared
	const category = legacyCategory(selection)
	if (!category) return null
	return { phDocumentType: category, documentType: PH_NOTARIAL_DOCUMENT_TYPE_LABELS[category] }
}

/** Input for the jurat must-be-unsigned rule, from the client's current choice. */
export function notarizationDocumentTypeUnsignedInput(value: NotarizationDocumentDetails): {
	phDocumentType: string
	documentType: string
} {
	const persisted = resolvePersistedNotarizationDocumentType(value)
	if (persisted) {
		const isLegacyLabel =
			!findSharedDocumentType(persisted.documentType) && persisted.phDocumentType !== "other"
		return {
			phDocumentType: persisted.phDocumentType,
			// Old broad labels fall back to the category rule, as before.
			documentType: isLegacyLabel ? "" : persisted.documentType,
		}
	}
	return {
		phDocumentType: value.documentTypeSelection,
		documentType:
			value.documentTypeSelection === NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE
				? value.customDocumentType
				: "",
	}
}

/** Per-field messages for the Upload a Document details form (QUA-309 / FEAT-018). */
export type NotarizationDocumentDetailsFieldErrors = {
	purposeOfNotarization?: string
	documentTypeSelection?: string
	customDocumentType?: string
}

export function notarizationDocumentDetailsFieldErrors(
	value: NotarizationDocumentDetails
): NotarizationDocumentDetailsFieldErrors {
	const errors: NotarizationDocumentDetailsFieldErrors = {}
	if (!value.purposeOfNotarization.trim()) {
		errors.purposeOfNotarization = "This field is required."
	}
	const selection = value.documentTypeSelection.trim()
	const isOther = selection === NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE
	const known =
		isOther || Boolean(findSharedDocumentType(selection)) || Boolean(legacyCategory(selection))
	if (!selection) {
		errors.documentTypeSelection = "This field is required."
	} else if (!known) {
		errors.documentTypeSelection = "Select a document type. Choose Others if yours is not listed."
	} else if (isOther && !value.customDocumentType.trim()) {
		errors.customDocumentType = "This field is required."
	} else if (
		isOther &&
		value.customDocumentType.trim().length > NOTARIZATION_DOCUMENT_TYPE_OTHER_MAX_LENGTH
	) {
		errors.customDocumentType = `Document type name must be ${NOTARIZATION_DOCUMENT_TYPE_OTHER_MAX_LENGTH} characters or fewer.`
	}
	return errors
}

export function validateNotarizationDocumentDetails(value: NotarizationDocumentDetails): {
	valid: boolean
	errors: string[]
} {
	const field = notarizationDocumentDetailsFieldErrors(value)
	const errors = [
		field.documentTypeSelection,
		field.customDocumentType,
		field.purposeOfNotarization,
		copyRequestLetterError(value),
	].filter((message): message is string => Boolean(message))
	return { valid: errors.length === 0, errors }
}

export function validateNotarizationAppointment(scheduledNotarizationAt: string): {
	valid: boolean
	errors: string[]
} {
	if (scheduledNotarizationAt.trim()) {
		if (isPastDateTimeLocal(scheduledNotarizationAt)) {
			return { valid: false, errors: [PAST_APPOINTMENT_ERROR] }
		}
		return { valid: true, errors: [] }
	}
	return { valid: false, errors: ["This field is required."] }
}

export function validateNotarizationRequestDetails(value: NotarizationRequestDetails): {
	valid: boolean
	errors: string[]
} {
	const document = validateNotarizationDocumentDetails(value)
	const appointment = validateNotarizationAppointment(value.scheduledNotarizationAt)
	return {
		valid: document.valid && appointment.valid,
		errors: [...document.errors, ...appointment.errors],
	}
}

/**
 * Fields QUA-380 may copy from the first uploaded file.
 * The Copy Request verification letter stays in each card's local state and is
 * not eligible. Submit still does not require that letter; QUA-382 tracks that gap.
 */
export const NOTARIZATION_AUTOFILL_FIELDS = [
	"documentTypeSelection",
	"customDocumentType",
	"notarizationType",
	"purposeOfNotarization",
] as const

export type NotarizationAutofillField = (typeof NOTARIZATION_AUTOFILL_FIELDS)[number]

const AUTOFILL_FIELD_LABELS: Record<NotarizationAutofillField, string> = {
	documentTypeSelection: "Document type",
	customDocumentType: "Document type name",
	notarizationType: "Notarial act / request",
	purposeOfNotarization: "Purpose of notarization or notarial request",
}

export interface NotarizationAutofillOverwrite {
	fileObjectId: string
	documentName: string
	field: NotarizationAutofillField
	label: string
	fromLabel: string
	toLabel: string
}

export interface NotarizationAutofillPlan {
	sourceId: string
	orderedIds: string[]
	source: NotarizationDocumentDetails
	/** Resolved current details for every file in this plan, including the source. */
	resolvedById: Record<string, NotarizationDocumentDetails>
	overwrites: NotarizationAutofillOverwrite[]
	/** Map after copying eligible fields onto destinations. Absent source keys stay absent. */
	nextDetails: Record<string, NotarizationDocumentDetails>
}

export interface NotarizationAutofillDocument {
	fileObjectId: string
	displayName: string | null
}

/** Fresh object. Destinations must not share this reference with the source or each other. */
export function copyEligibleNotarizationDetails(
	source: NotarizationDocumentDetails
): NotarizationDocumentDetails {
	return {
		documentTypeSelection: source.documentTypeSelection,
		customDocumentType: source.customDocumentType,
		notarizationType: source.notarizationType,
		purposeOfNotarization: source.purposeOfNotarization,
	}
}

/**
 * Eligible-field copies drop every other property. The Copy Request letter is
 * per file (RON-127) and must survive an overwrite of purpose, type, or instrument.
 */
function withStoredCopyRequest(
	next: NotarizationDocumentDetails,
	stored: NotarizationDocumentDetails | undefined
): NotarizationDocumentDetails {
	if (!stored?.copyRequest) return next
	return { ...next, copyRequest: stored.copyRequest }
}

/** Stored details, or the same initial value the details card shows when the key is absent. */
export function resolveNotarizationDocumentDetails(
	detailsByFile: Record<string, NotarizationDocumentDetails>,
	fileObjectId: string
): NotarizationDocumentDetails {
	const stored = detailsByFile[fileObjectId]
	return stored
		? copyEligibleNotarizationDetails(stored)
		: createInitialNotarizationDocumentDetails()
}

/**
 * Ids that newly appear in `uploadedDocs`. An id missing from `notarizationByFile`
 * is not new. Ids stay in `seen` after removal so a later reorder cannot seed them.
 */
export function noteNewlyAddedUploadIds(
	seen: ReadonlySet<string>,
	currentIds: readonly string[]
): { seen: Set<string>; addedIds: string[] } {
	const addedIds: string[] = []
	for (const id of currentIds) {
		if (!seen.has(id)) addedIds.push(id)
	}
	const next = new Set(seen)
	for (const id of currentIds) next.add(id)
	return { seen: next, addedIds }
}

/**
 * Copies `source` onto ids that just appeared, except the current first file.
 * Caller resolves `source` from the current first file before calling.
 */
export function seedNewlyAddedDocumentDetails(input: {
	autofillEnabled: boolean
	sourceId: string
	source: NotarizationDocumentDetails
	addedIds: readonly string[]
	detailsByFile: Record<string, NotarizationDocumentDetails>
}): Record<string, NotarizationDocumentDetails> {
	if (!input.autofillEnabled || input.addedIds.length === 0) return input.detailsByFile
	let next: Record<string, NotarizationDocumentDetails> | null = null
	for (const id of input.addedIds) {
		if (id === input.sourceId) continue
		if (!next) next = { ...input.detailsByFile }
		next[id] = copyEligibleNotarizationDetails(input.source)
	}
	return next ?? input.detailsByFile
}

function eligibleFieldIsEmpty(
	field: NotarizationAutofillField,
	value: NotarizationDocumentDetails
): boolean {
	if (field === "notarizationType") return false
	return value[field].trim().length === 0
}

function eligibleFieldDiffers(
	field: NotarizationAutofillField,
	source: NotarizationDocumentDetails,
	dest: NotarizationDocumentDetails
): boolean {
	if (field === "notarizationType") return source.notarizationType !== dest.notarizationType
	return source[field].trim() !== dest[field].trim()
}

function displayEligibleValue(
	field: NotarizationAutofillField,
	value: NotarizationDocumentDetails
): string {
	if (field === "documentTypeSelection") {
		const selection = value.documentTypeSelection
		if (!selection.trim()) return ""
		return (
			notarizationDocumentTypeOptionsFor(selection).find(option => option.value === selection)
				?.label ?? selection
		)
	}
	if (field === "notarizationType") {
		return (
			[...NOTARIAL_ACT_TYPE_OPTIONS, ...NOTARIAL_REQUEST_TYPE_OPTIONS].find(
				option => option.value === value.notarizationType
			)?.label ?? value.notarizationType
		)
	}
	return value[field]
}

function detailsRawEqual(
	left: NotarizationDocumentDetails,
	right: NotarizationDocumentDetails
): boolean {
	return (
		left.documentTypeSelection === right.documentTypeSelection &&
		left.customDocumentType === right.customDocumentType &&
		left.notarizationType === right.notarizationType &&
		left.purposeOfNotarization === right.purposeOfNotarization
	)
}

/** True when the card still shows the same blanks as a never-edited details form. */
export function isUntouchedNotarizationDetails(value: NotarizationDocumentDetails): boolean {
	return detailsRawEqual(value, createInitialNotarizationDocumentDetails())
}

/**
 * Merge first-document eligible fields into a destination while autofill stays on.
 * Untouched destinations — or ones still mirroring `lastMirroredSource` — get a
 * full eligible copy so check-then-fill can progress field by field. Other
 * destinations only receive empty string fields.
 */
export function mergeAutofillIntoDestination(
	source: NotarizationDocumentDetails,
	dest: NotarizationDocumentDetails,
	lastMirroredSource?: NotarizationDocumentDetails | null
): NotarizationDocumentDetails {
	if (
		isUntouchedNotarizationDetails(dest) ||
		(lastMirroredSource !== null &&
			lastMirroredSource !== undefined &&
			detailsRawEqual(dest, lastMirroredSource))
	) {
		return copyEligibleNotarizationDetails(source)
	}
	const next = copyEligibleNotarizationDetails(dest)
	let changed = false
	for (const field of NOTARIZATION_AUTOFILL_FIELDS) {
		if (field === "notarizationType") continue
		if (!eligibleFieldIsEmpty(field, dest) || eligibleFieldIsEmpty(field, source)) continue
		next[field] = source[field]
		changed = true
	}
	return changed ? next : dest
}

export interface PropagateAutofillDetailsResult {
	detailsByFile: Record<string, NotarizationDocumentDetails>
	lastMirroredSource: NotarizationDocumentDetails | null
}

/**
 * While autofill is enabled, keep live (unpinned) destinations aligned with the
 * first document as it is filled. Pinned ids already received a committed one-shot
 * snapshot and are left alone so later source edits stay independent.
 */
export function propagateAutofillDetailsWhileEnabled(input: {
	autofillEnabled: boolean
	documents: readonly NotarizationAutofillDocument[]
	detailsByFile: Record<string, NotarizationDocumentDetails>
	pinnedIds?: ReadonlySet<string>
	lastMirroredSource?: NotarizationDocumentDetails | null
}): PropagateAutofillDetailsResult {
	const lastMirroredSource = input.lastMirroredSource ?? null
	if (!input.autofillEnabled || input.documents.length < 2) {
		return { detailsByFile: input.detailsByFile, lastMirroredSource }
	}
	const sourceDocument = input.documents[0]
	if (!sourceDocument) {
		return { detailsByFile: input.detailsByFile, lastMirroredSource }
	}
	const sourceId = sourceDocument.fileObjectId
	const source = resolveNotarizationDocumentDetails(input.detailsByFile, sourceId)
	if (isUntouchedNotarizationDetails(source)) {
		return { detailsByFile: input.detailsByFile, lastMirroredSource }
	}
	const pinnedIds = input.pinnedIds
	let next: Record<string, NotarizationDocumentDetails> | null = null
	for (let index = 1; index < input.documents.length; index++) {
		const document = input.documents[index]
		if (!document || document.fileObjectId === sourceId) continue
		const id = document.fileObjectId
		if (pinnedIds?.has(id)) continue
		const dest = resolveNotarizationDocumentDetails(input.detailsByFile, id)
		const merged = mergeAutofillIntoDestination(source, dest, lastMirroredSource)
		if (detailsRawEqual(merged, dest) && input.detailsByFile[id]) continue
		if (
			detailsRawEqual(merged, dest) &&
			!input.detailsByFile[id] &&
			isUntouchedNotarizationDetails(merged)
		) {
			continue
		}
		if (!next) next = { ...input.detailsByFile }
		next[id] = withStoredCopyRequest(merged, input.detailsByFile[id])
	}
	return {
		detailsByFile: next ?? input.detailsByFile,
		lastMirroredSource: copyEligibleNotarizationDetails(source),
	}
}

/** One-time copy plan. Returns null when fewer than two documents are present. */
export function planNotarizationDetailsAutofill(
	documents: readonly NotarizationAutofillDocument[],
	detailsByFile: Record<string, NotarizationDocumentDetails>
): NotarizationAutofillPlan | null {
	const sourceDocument = documents[0]
	if (!sourceDocument || documents.length < 2) return null
	const sourceId = sourceDocument.fileObjectId
	const source = resolveNotarizationDocumentDetails(detailsByFile, sourceId)
	const orderedIds = documents.map(document => document.fileObjectId)
	const resolvedById: Record<string, NotarizationDocumentDetails> = { [sourceId]: source }
	const overwrites: NotarizationAutofillOverwrite[] = []
	const nextDetails = { ...detailsByFile }
	documents.forEach((document, index) => {
		if (index === 0 || document.fileObjectId === sourceId) return
		const resolved = resolveNotarizationDocumentDetails(detailsByFile, document.fileObjectId)
		resolvedById[document.fileObjectId] = resolved
		const documentName = document.displayName?.trim() || `Document ${index + 1}`
		for (const field of NOTARIZATION_AUTOFILL_FIELDS) {
			if (eligibleFieldIsEmpty(field, resolved) || !eligibleFieldDiffers(field, source, resolved)) {
				continue
			}
			overwrites.push({
				fileObjectId: document.fileObjectId,
				documentName,
				field,
				label: AUTOFILL_FIELD_LABELS[field],
				fromLabel: displayEligibleValue(field, resolved),
				toLabel: displayEligibleValue(field, source),
			})
		}
		nextDetails[document.fileObjectId] = withStoredCopyRequest(
			copyEligibleNotarizationDetails(source),
			detailsByFile[document.fileObjectId]
		)
	})
	return { sourceId, orderedIds, source, resolvedById, overwrites, nextDetails }
}

/** True when a stored preview still describes the current file list and eligible values. */
export function autofillPlansMatch(
	preview: NotarizationAutofillPlan,
	fresh: NotarizationAutofillPlan
): boolean {
	if (preview.sourceId !== fresh.sourceId) return false
	if (preview.orderedIds.length !== fresh.orderedIds.length) return false
	for (let index = 0; index < preview.orderedIds.length; index++) {
		if (preview.orderedIds[index] !== fresh.orderedIds[index]) return false
	}
	if (!detailsRawEqual(preview.source, fresh.source)) return false
	for (const id of preview.orderedIds) {
		const left = preview.resolvedById[id]
		const right = fresh.resolvedById[id]
		if (!left || !right || !detailsRawEqual(left, right)) return false
	}
	return true
}
