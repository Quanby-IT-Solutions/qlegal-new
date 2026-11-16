import {
	formatGovernmentIdTypeLabel,
	readHypervergeTransactionDocumentType,
} from "@/services/hyperverge/government-id-type-label"
import { extractIdTypeFromOcr } from "@/services/hyperverge/hyperverge-kyc-ocr"

/**
 * The ID-verification line the acknowledgment prints, shared with the
 * Certificate of Completion.
 *
 * A client profile wins, then an ENP profile (an affiant who only has one is
 * still identified), then the HyperVerge document type on the stored
 * transaction or its OCR. A label that is already display text passes through
 * `formatGovernmentIdTypeLabel` unchanged.
 */
export function idVerificationLabel(input: {
	clientGovernmentIdType?: string | null
	enpGovernmentIdType?: string | null
	hypervergeRaw?: unknown
	ocr?: unknown
}): string | null {
	return (
		formatGovernmentIdTypeLabel(input.clientGovernmentIdType) ||
		formatGovernmentIdTypeLabel(input.enpGovernmentIdType) ||
		formatGovernmentIdTypeLabel(readHypervergeTransactionDocumentType(input.hypervergeRaw)) ||
		formatGovernmentIdTypeLabel(ocrIdType(input.ocr)) ||
		null
	)
}

function ocrIdType(ocr: unknown): string | null {
	if (!ocr || typeof ocr !== "object" || Array.isArray(ocr)) return null
	const record = ocr as Record<string, unknown>
	const merged = record.mergedFields
	const fields =
		merged && typeof merged === "object" && !Array.isArray(merged)
			? (merged as Record<string, unknown>)
			: record
	return extractIdTypeFromOcr(fields)
}
