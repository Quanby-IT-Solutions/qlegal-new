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
 * Jurat is always signed in front of the notary — pre-signed is never offered.
 * Instrument / PH document category alone must not hide the signing-status choice;
 * only the selected notarial act does.
 */
export function notarialActRequiresUnsigned(
	notarizationType: string | null | undefined
): boolean {
	return notarizationType === "jurat"
}

/**
 * @deprecated Use {@link notarialActRequiresUnsigned}. Kept as a thin alias so older
 * call sites keep compiling until they switch to the notarial-act gate.
 */
export function documentTypeRequiresUnsigned(input: {
	phDocumentType?: string | null
	documentType?: string | null
	documentTypeOther?: string | null
	notarizationType?: string | null
}): boolean {
	return notarialActRequiresUnsigned(input.notarizationType)
}

/** @deprecated Prefer {@link notarialActRequiresUnsigned}; instrument names no longer force live. */
export function instrumentNameRequiresUnsigned(_name: string | null | undefined): boolean {
	return false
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
