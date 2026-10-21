import {
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"

/** Matches `documentType` on create-review-request (1–255). */
export const NOTARIZATION_DOCUMENT_TYPE_MAX_LENGTH = 255

/** Purpose and instrument name for one attached file. */
export interface NotarizationDocumentDetails {
	purposeOfNotarization: string
	/**
	 * Combobox value: a listed instrument name, or `DOCUMENT_INSTRUMENT_OTHER_VALUE`.
	 * Kept separate from the typed name so choosing Other can reveal the text field.
	 */
	documentTypeSelection: string
	/** Free-text instrument name. Used only when Other is selected. */
	customDocumentType: string
}

export interface NotarizationRequestDetails extends NotarizationDocumentDetails {
	scheduledNotarizationAt: string
}

export function createInitialNotarizationDocumentDetails(): NotarizationDocumentDetails {
	return {
		purposeOfNotarization: "",
		documentTypeSelection: "",
		customDocumentType: "",
	}
}

export function createInitialNotarizationRequestDetails(): NotarizationRequestDetails {
	return {
		...createInitialNotarizationDocumentDetails(),
		scheduledNotarizationAt: "",
	}
}

/** Human-readable instrument name stored as `clientDocumentType`. Never the Other sentinel. */
export function resolveNotarizationDocumentType(value: NotarizationDocumentDetails): string {
	return resolveDocumentInstrumentTitle(value.documentTypeSelection, value.customDocumentType)
}

export function validateNotarizationDocumentDetails(value: NotarizationDocumentDetails): {
	valid: boolean
	errors: string[]
} {
	const errors: string[] = []
	if (!value.purposeOfNotarization.trim()) {
		errors.push("Enter why you need this document notarized.")
	}
	const documentType = resolveDocumentInstrumentTitle(
		value.documentTypeSelection,
		value.customDocumentType
	)
	if (!value.documentTypeSelection.trim()) {
		errors.push("Select a document type. Choose Other if yours is not listed.")
	} else if (
		value.documentTypeSelection === DOCUMENT_INSTRUMENT_OTHER_VALUE &&
		!value.customDocumentType.trim()
	) {
		errors.push("Enter the name of your document type.")
	} else if (!documentType) {
		errors.push("Select a document type. Choose Other if yours is not listed.")
	} else if (documentType.length > NOTARIZATION_DOCUMENT_TYPE_MAX_LENGTH) {
		errors.push("Document type name must be 255 characters or fewer.")
	}
	return { valid: errors.length === 0, errors }
}

export function validateNotarizationAppointment(scheduledNotarizationAt: string): {
	valid: boolean
	errors: string[]
} {
	if (scheduledNotarizationAt.trim()) return { valid: true, errors: [] }
	return { valid: false, errors: ["Choose a preferred appointment time."] }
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
