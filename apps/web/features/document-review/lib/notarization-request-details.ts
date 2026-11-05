import {
	findSharedDocumentType,
	persistedFieldsForSharedDocumentType,
	PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
	PH_NOTARIAL_DOCUMENT_TYPE_LABELS,
	PhNotarialDocumentTypeEnum,
	SHARED_DOCUMENT_TYPES,
	type Appointment,
	type PhNotarialDocumentType,
} from "@repo/contracts"

import { isPastDateTimeLocal, PAST_APPOINTMENT_ERROR } from "@/core/lib/manila-date-bounds"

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

/** Value used for Other in the client Document Type picker. */
export const NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE = "other"

/** Shared catalog options plus Other: the same names the ENP Send quote modal shows. */
export const NOTARIZATION_DOCUMENT_TYPE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
	...SHARED_DOCUMENT_TYPES.map(t => ({ value: t.name, label: t.name })),
	{ value: NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE, label: "Other" },
]

/**
 * Options for one picker. A legacy broad category saved before QUA-304 stays
 * visible (with its old label) so the field never blanks out.
 */
export function notarizationDocumentTypeOptionsFor(
	selection: string
): ReadonlyArray<{ value: string; label: string }> {
	const legacy = legacyCategory(selection)
	if (!legacy || legacy === "other") return NOTARIZATION_DOCUMENT_TYPE_OPTIONS
	return [
		...NOTARIZATION_DOCUMENT_TYPE_OPTIONS.slice(0, -1),
		{ value: legacy, label: PH_NOTARIAL_DOCUMENT_TYPE_LABELS[legacy] },
		...NOTARIZATION_DOCUMENT_TYPE_OPTIONS.slice(-1),
	]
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
		errors.documentTypeSelection = "Select a document type. Choose Other if yours is not listed."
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
