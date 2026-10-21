import {
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"

/** Matches `documentType` on create-review-request (1–255). */
export const NOTARIZATION_DOCUMENT_TYPE_MAX_LENGTH = 255

export interface NotarizationRequestDetails {
	purposeOfNotarization: string
	/**
	 * Combobox value: a listed instrument name, or `DOCUMENT_INSTRUMENT_OTHER_VALUE`.
	 * Kept separate from the typed name so choosing Other can reveal the text field.
	 */
	documentTypeSelection: string
	/** Free-text instrument name. Used only when Other is selected. */
	customDocumentType: string
	scheduledNotarizationAt: string
}

export function createInitialNotarizationRequestDetails(): NotarizationRequestDetails {
	return {
		purposeOfNotarization: "",
		documentTypeSelection: "",
		customDocumentType: "",
		scheduledNotarizationAt: "",
	}
}

/** Human-readable instrument name stored as `clientDocumentType`. Never the Other sentinel. */
export function resolveNotarizationDocumentType(value: NotarizationRequestDetails): string {
	return resolveDocumentInstrumentTitle(value.documentTypeSelection, value.customDocumentType)
}

export function validateNotarizationRequestDetails(value: NotarizationRequestDetails): {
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
	if (!value.scheduledNotarizationAt.trim()) {
		errors.push("Choose a preferred appointment time.")
	}
	return { valid: errors.length === 0, errors }
}
