import { z } from "zod"

/** Default aggregate upload cap per document-review request. */
export const DOCUMENT_UPLOAD_LIMIT_BASE_MB = 25 as const
/** Larger cap the client may choose; adds 1 Qredit to the ENP's quote. */
export const DOCUMENT_UPLOAD_LIMIT_MAX_MB = 50 as const

/**
 * Max files on one document-review / quote. Upload `documents` and quote `lineItems`
 * must share this ceiling so Send quote never rejects a request the client could upload.
 */
export const MAX_DOCUMENT_REVIEW_DOCUMENTS = 100 as const

/** Legacy free tier stored on older requests; treated as the base cap. */
const LEGACY_UPLOAD_LIMIT_MB = 15

export const DocumentUploadLimitMbSchema = z.union([
	z.literal(DOCUMENT_UPLOAD_LIMIT_BASE_MB),
	z.literal(DOCUMENT_UPLOAD_LIMIT_MAX_MB),
])

export type DocumentUploadLimitMb = z.infer<typeof DocumentUploadLimitMbSchema>

export function bytesForUploadLimitMb(mb: number): number {
	const n = Math.floor(mb)
	if (!Number.isFinite(n) || n <= 0) return 0
	return n * 1024 * 1024
}

export function normalizeDocumentUploadLimitMb(
	value: number | null | undefined
): DocumentUploadLimitMb {
	if (value === DOCUMENT_UPLOAD_LIMIT_MAX_MB) return DOCUMENT_UPLOAD_LIMIT_MAX_MB
	if (value === LEGACY_UPLOAD_LIMIT_MB) return DOCUMENT_UPLOAD_LIMIT_BASE_MB
	return DOCUMENT_UPLOAD_LIMIT_BASE_MB
}
