import { z } from "zod"

/**
 * Philippine notarial categories for the client upload modal, in display order.
 * `other` is the only value that carries a free-text name.
 */
export const PH_NOTARIAL_DOCUMENT_TYPES = [
	"affidavit",
	"power_of_attorney",
	"deed",
	"contract_agreement",
	"mortgage_security",
	"waiver_release_quitclaim",
	"consent_authorization",
	"certification_sworn_declaration",
	"promissory_note",
	"notarial_will",
	"other",
] as const

export const PhNotarialDocumentTypeEnum = z.enum(PH_NOTARIAL_DOCUMENT_TYPES, {
	error: "Invalid document type.",
})

export type PhNotarialDocumentType = z.infer<typeof PhNotarialDocumentTypeEnum>

/** Free-text name stored in `document_type_other` when the category is Other. */
export const PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH = 120

export const PH_NOTARIAL_DOCUMENT_TYPE_LABELS = {
	affidavit: "Affidavit",
	power_of_attorney: "Special/General Power of Attorney",
	deed: "Deed (Sale, Donation, Assignment, Extrajudicial Settlement)",
	contract_agreement: "Contract/Agreement (Lease, Loan, Employment, MOA/MOU)",
	mortgage_security: "Mortgage/Security document (and releases)",
	waiver_release_quitclaim: "Waiver/Release/Quitclaim",
	consent_authorization:
		"Consent/Authorization (e.g. parental travel consent, letter of authority)",
	certification_sworn_declaration:
		"Certification/Sworn declaration (Secretary's certificate, board resolution, verification/certification against forum shopping)",
	promissory_note: "Promissory note/Acknowledgment of debt",
	notarial_will: "Notarial will",
	other: "Other (free text)",
} as const satisfies Record<PhNotarialDocumentType, string>

export const PH_NOTARIAL_DOCUMENT_TYPE_OPTIONS = PH_NOTARIAL_DOCUMENT_TYPES.map(value => ({
	value,
	label: PH_NOTARIAL_DOCUMENT_TYPE_LABELS[value],
}))

/**
 * Categories the client swears to in front of the notary.
 * Affidavits cover identity affidavits. Sworn declarations cover verifications
 * and the court forms bundled in that option.
 */
const JURAT_PH_DOCUMENT_TYPES = new Set<PhNotarialDocumentType>([
	"affidavit",
	"certification_sworn_declaration",
])

/**
 * Instrument names that are jurats even under Other or an ENP-typed title:
 * affidavits, sworn declarations and statements, depositions, court verifications
 * and pleadings, petitions, and license applications.
 */
const JURAT_INSTRUMENT_NAME =
	/\b(affidavits?|sworn|depositions?|verifications?|pleadings?|petitions?)\b/i

const LICENSE_APPLICATION_NAME = /\blicen[cs]e\b/i
const APPLICATION_NAME = /\bapplications?\b/i

export function instrumentNameRequiresUnsigned(name: string | null | undefined): boolean {
	const title = name?.trim() ?? ""
	if (!title) return false
	if (JURAT_INSTRUMENT_NAME.test(title)) return true
	return LICENSE_APPLICATION_NAME.test(title) && APPLICATION_NAME.test(title)
}

/**
 * True when this document must be unsigned because it is a jurat.
 * A concrete instrument name that is not a jurat wins, so an ENP can reclassify
 * a mislabeled upload. An empty name falls back to the PH category.
 */
export function documentTypeRequiresUnsigned(input: {
	phDocumentType?: string | null
	documentType?: string | null
	documentTypeOther?: string | null
}): boolean {
	const category = input.phDocumentType?.trim() ?? ""
	const name = input.documentTypeOther?.trim() || input.documentType?.trim() || ""
	if (name && instrumentNameRequiresUnsigned(name)) return true
	if (name) return false
	return JURAT_PH_DOCUMENT_TYPES.has(category as PhNotarialDocumentType)
}

export const PhDocumentTypeOtherSchema = z
	.string()
	.trim()
	.min(1, "Enter the name of your document type.")
	.max(
		PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
		`Document type name must be ${PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH} characters or fewer.`
	)

const optionalDocumentTypeOther = z
	.string()
	.trim()
	.max(
		PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
		`Document type name must be ${PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH} characters or fewer.`
	)
	.optional()

export interface PhDocumentTypeSelectionInput {
	phDocumentType?: string | null
	documentTypeOther?: string | null
}

/** Shared rule: Other requires a trimmed name; every other category forbids one. */
export function refinePhDocumentTypeSelection(
	value: PhDocumentTypeSelectionInput,
	ctx: z.RefinementCtx,
	pathPrefix: Array<string | number> = []
): void {
	const other = value.documentTypeOther?.trim() ?? ""
	if (value.phDocumentType === "other") {
		if (!other) {
			ctx.addIssue({
				code: "custom",
				path: [...pathPrefix, "documentTypeOther"],
				message: "Enter the name of your document type.",
			})
		}
		return
	}
	if (other) {
		ctx.addIssue({
			code: "custom",
			path: [...pathPrefix, "documentTypeOther"],
			message: "Document type name is only allowed when the type is Other.",
		})
	}
}

export const PhDocumentTypeSelectionSchema = z
	.object({
		phDocumentType: PhNotarialDocumentTypeEnum.optional(),
		documentTypeOther: optionalDocumentTypeOther,
	})
	.superRefine((value, ctx) => {
		refinePhDocumentTypeSelection(value, ctx)
	})
