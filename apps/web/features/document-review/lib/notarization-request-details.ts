import {
	PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
	PH_NOTARIAL_DOCUMENT_TYPE_LABELS,
	PhNotarialDocumentTypeEnum,
	type Appointment,
	type PhNotarialDocumentType,
} from "@repo/contracts"

import { validateCopyRequestVerification } from "@/features/legal-templates/lib/copy-request-verification-pdf"
import type { CopyRequestVerificationData } from "@/features/legal-templates/types"

/** Free-text name stored when the client chooses Other. */
export const NOTARIZATION_DOCUMENT_TYPE_OTHER_MAX_LENGTH = PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH

/** Purpose and instrument category for one attached file. */
export interface NotarizationDocumentDetails {
	purposeOfNotarization: string
	/**
	 * One of the PH notarial categories, or empty before the client chooses.
	 * `other` reveals the free-text name.
	 */
	documentTypeSelection: string
	/** Free-text instrument name. Used only when Other is selected. */
	customDocumentType: string
	/** Notarial act or request the client selected for this file. */
	notarizationType: Appointment["notarizationType"]
	/**
	 * Certified True Copy: filled Copy Request letter. On submit this becomes the
	 * PDF shown in the REN / IEN notarization session.
	 */
	copyRequestVerification?: CopyRequestVerificationData | null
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

function selectedCategory(value: NotarizationDocumentDetails): PhNotarialDocumentType | null {
	const parsed = PhNotarialDocumentTypeEnum.safeParse(value.documentTypeSelection)
	return parsed.success ? parsed.data : null
}

/** Human-readable instrument name stored as `document_type`. Never the raw category key. */
export function resolveNotarizationDocumentType(value: NotarizationDocumentDetails): string {
	const category = selectedCategory(value)
	if (!category) return ""
	if (category === "other") return value.customDocumentType.trim()
	return PH_NOTARIAL_DOCUMENT_TYPE_LABELS[category]
}

/** Category plus the columns the upload API persists on the document row. */
export function resolvePersistedNotarizationDocumentType(
	value: NotarizationDocumentDetails
): PersistedNotarizationDocumentType | null {
	const category = selectedCategory(value)
	if (!category) return null
	if (category === "other") {
		const documentTypeOther = value.customDocumentType.trim()
		if (!documentTypeOther) return null
		return { phDocumentType: "other", documentType: documentTypeOther, documentTypeOther }
	}
	return {
		phDocumentType: category,
		documentType: PH_NOTARIAL_DOCUMENT_TYPE_LABELS[category],
	}
}

export function validateNotarizationDocumentDetails(value: NotarizationDocumentDetails): {
	valid: boolean
	errors: string[]
} {
	const errors: string[] = []
	if (!value.purposeOfNotarization.trim()) {
		errors.push("Enter why you need this document notarized or this notarial request.")
	}
	const category = selectedCategory(value)
	if (!value.documentTypeSelection.trim()) {
		errors.push("Select a document type. Choose Other if yours is not listed.")
	} else if (!category) {
		errors.push("Select a document type. Choose Other if yours is not listed.")
	} else if (category === "other" && !value.customDocumentType.trim()) {
		errors.push("Enter the name of your document type.")
	} else if (
		category === "other" &&
		value.customDocumentType.trim().length > NOTARIZATION_DOCUMENT_TYPE_OTHER_MAX_LENGTH
	) {
		errors.push(
			`Document type name must be ${NOTARIZATION_DOCUMENT_TYPE_OTHER_MAX_LENGTH} characters or fewer.`
		)
	}
	if (value.notarizationType === "copy_certification") {
		const copyRequest = validateCopyRequestVerification(value.copyRequestVerification)
		if (!copyRequest.valid) {
			errors.push(
				"Fill out the Copy Request form. That letter is the document used in your REN or IEN session."
			)
		}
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
