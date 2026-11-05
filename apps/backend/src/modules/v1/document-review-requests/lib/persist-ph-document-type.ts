import { ORPCError } from "@orpc/server"

import {
	findSharedDocumentType,
	PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
	PH_NOTARIAL_DOCUMENT_TYPE_LABELS,
	PhNotarialDocumentTypeEnum,
	type PhNotarialDocumentType,
} from "@repo/contracts"

export interface PersistedPhDocumentType {
	/** Enum category. Null when the caller did not send one (legacy uploads). */
	phDocumentType: PhNotarialDocumentType | null
	/** Trimmed free-text name. Set only when the category is `other`. */
	documentTypeOther: string | null
	/**
	 * Instrument name stored on the existing `document_type` text column.
	 * Listed categories use the shared catalog name when one was sent for that
	 * category, else the category label. Other uses the typed name.
	 * Legacy callers that omit the category keep the name they already sent.
	 */
	documentType: string | null
}

/**
 * Validate a client upload's category and the columns written on the document row.
 * An unknown category is `BAD_REQUEST`, which is also what oRPC returns when the
 * contract schema rejects the same value during input decode.
 */
export function persistedPhDocumentTypeFields(input: {
	phDocumentType?: string | null
	documentTypeOther?: string | null
	documentType?: string | null
}): PersistedPhDocumentType {
	const rawCategory = input.phDocumentType?.trim() || null
	const other = input.documentTypeOther?.trim() ?? ""
	const legacyName = input.documentType?.trim() || null

	if (!rawCategory) {
		if (other) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Document type name is only allowed when the type is Other.",
			})
		}
		return { phDocumentType: null, documentTypeOther: null, documentType: legacyName }
	}

	const parsed = PhNotarialDocumentTypeEnum.safeParse(rawCategory)
	if (!parsed.success) {
		throw new ORPCError("BAD_REQUEST", { message: "Invalid document type." })
	}

	if (parsed.data === "other") {
		if (!other) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter the name of your document type.",
			})
		}
		if (other.length > PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Document type name must be ${PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH} characters or fewer.`,
			})
		}
		return { phDocumentType: "other", documentTypeOther: other, documentType: other }
	}

	if (other) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Document type name is only allowed when the type is Other.",
		})
	}

	// QUA-304: a shared catalog name (e.g. Affidavit of Loss) is kept when it
	// belongs to the chosen category, so Client and ENP see the same name.
	const shared = findSharedDocumentType(legacyName)
	return {
		phDocumentType: parsed.data,
		documentTypeOther: null,
		documentType:
			shared && shared.phDocumentType === parsed.data
				? shared.name
				: PH_NOTARIAL_DOCUMENT_TYPE_LABELS[parsed.data],
	}
}

export function persistedPhDocumentTypeForUploadFile(
	doc: {
		phDocumentType?: string | null
		documentTypeOther?: string | null
		documentType?: string | null
	},
	request: {
		phDocumentType?: string | null
		documentTypeOther?: string | null
		documentType?: string | null
	}
): PersistedPhDocumentType {
	const fileChoseCategory =
		doc.phDocumentType !== undefined && doc.phDocumentType !== null && doc.phDocumentType !== ""
	return persistedPhDocumentTypeFields({
		phDocumentType: fileChoseCategory ? doc.phDocumentType : request.phDocumentType,
		documentTypeOther: fileChoseCategory
			? doc.documentTypeOther
			: (doc.documentTypeOther ?? request.documentTypeOther),
		documentType: doc.documentType ?? request.documentType,
	})
}
