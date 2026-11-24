import type { PhNotarialDocumentType } from "@repo/contracts"

export const AVAILABLE_DOCUMENTS_PATH = "/available-documents"

const CATEGORY_SHORT_LABELS = {
	affidavit: "Affidavit",
	power_of_attorney: "Power of Attorney",
	deed: "Deed",
	contract_agreement: "Contract/Agreement",
	mortgage_security: "Mortgage/Security",
	waiver_release_quitclaim: "Waiver/Release/Quitclaim",
	consent_authorization: "Consent/Authorization",
	certification_sworn_declaration: "Certification",
	promissory_note: "Promissory note",
	notarial_will: "Notarial will",
	other: "Other",
} as const satisfies Record<PhNotarialDocumentType, string>

export function availableDocumentCategoryShortLabel(category: PhNotarialDocumentType): string {
	return CATEGORY_SHORT_LABELS[category]
}

export function availableDocumentTypeLabel(row: {
	category: PhNotarialDocumentType
	otherName: string | null
}): string {
	if (row.category === "other") {
		const name = row.otherName?.trim()
		return name ? `Other · ${name}` : "Other"
	}
	return CATEGORY_SHORT_LABELS[row.category]
}

/** Title / tooltip for every document type on a grouped upload row. */
export function availableDocumentTypesTitle(
	documents: readonly { category: PhNotarialDocumentType; otherName: string | null }[]
): string {
	return documents.map(document => availableDocumentTypeLabel(document)).join(", ")
}

/** QChat context for a single-file or multi-file upload. */
export function availableDocumentChatLabel(
	documents: readonly { documentName: string }[]
): string | undefined {
	if (documents.length === 0) return undefined
	if (documents.length === 1) return documents[0]?.documentName
	return `${documents.length} documents`
}

export function availableDocumentsHref(reviewRequestId?: string | null): string {
	const id = reviewRequestId?.trim()
	if (!id) return AVAILABLE_DOCUMENTS_PATH
	return `${AVAILABLE_DOCUMENTS_PATH}?review=${encodeURIComponent(id)}`
}

/** Unclaimed open-pool detail is no longer a claim entry. */
export function enpShouldLeaveOpenPoolDetail(
	request: { status: string; enpId: string | null } | null | undefined
): boolean {
	return Boolean(request && request.status === "open" && !request.enpId?.trim())
}
