import { z } from "zod"

/** Free default aggregate upload cap per document-review request. */
export const DOCUMENT_UPLOAD_LIMIT_BASE_MB = 15 as const
/** First paid tier (+10MB for ₱50). */
export const DOCUMENT_UPLOAD_LIMIT_MID_MB = 25 as const
/** Max paid tier (₱50 from mid, or ₱100 from base). */
export const DOCUMENT_UPLOAD_LIMIT_MAX_MB = 50 as const

export const DOCUMENT_UPLOAD_LIMIT_STEP_PHP = 50 as const

export const DocumentUploadLimitMbSchema = z.union([
	z.literal(DOCUMENT_UPLOAD_LIMIT_BASE_MB),
	z.literal(DOCUMENT_UPLOAD_LIMIT_MID_MB),
	z.literal(DOCUMENT_UPLOAD_LIMIT_MAX_MB),
])

export type DocumentUploadLimitMb = z.infer<typeof DocumentUploadLimitMbSchema>

export const DocumentUploadLimitTargetMbSchema = z.union([
	z.literal(DOCUMENT_UPLOAD_LIMIT_MID_MB),
	z.literal(DOCUMENT_UPLOAD_LIMIT_MAX_MB),
])

export type DocumentUploadLimitTargetMb = z.infer<typeof DocumentUploadLimitTargetMbSchema>

export function bytesForUploadLimitMb(mb: number): number {
	const n = Math.floor(mb)
	if (!Number.isFinite(n) || n <= 0) return 0
	return n * 1024 * 1024
}

export function normalizeDocumentUploadLimitMb(
	value: number | null | undefined
): DocumentUploadLimitMb {
	if (value === DOCUMENT_UPLOAD_LIMIT_MAX_MB) return DOCUMENT_UPLOAD_LIMIT_MAX_MB
	if (value === DOCUMENT_UPLOAD_LIMIT_MID_MB) return DOCUMENT_UPLOAD_LIMIT_MID_MB
	return DOCUMENT_UPLOAD_LIMIT_BASE_MB
}

/**
 * Server-side price for a one-step or jump upgrade. Returns null when the move is invalid
 * (downgrade, same tier, or unsupported from/to pair).
 */
export function resolveUploadLimitUpgradePricePhp(
	fromMb: number,
	toMb: number
): number | null {
	const from = normalizeDocumentUploadLimitMb(fromMb)
	if (toMb !== DOCUMENT_UPLOAD_LIMIT_MID_MB && toMb !== DOCUMENT_UPLOAD_LIMIT_MAX_MB) {
		return null
	}
	if (toMb <= from) return null
	if (from === DOCUMENT_UPLOAD_LIMIT_BASE_MB && toMb === DOCUMENT_UPLOAD_LIMIT_MID_MB) {
		return DOCUMENT_UPLOAD_LIMIT_STEP_PHP
	}
	if (from === DOCUMENT_UPLOAD_LIMIT_MID_MB && toMb === DOCUMENT_UPLOAD_LIMIT_MAX_MB) {
		return DOCUMENT_UPLOAD_LIMIT_STEP_PHP
	}
	if (from === DOCUMENT_UPLOAD_LIMIT_BASE_MB && toMb === DOCUMENT_UPLOAD_LIMIT_MAX_MB) {
		return DOCUMENT_UPLOAD_LIMIT_STEP_PHP * 2
	}
	return null
}

export function uploadLimitUpgradeOptions(fromMb: number): Array<{
	targetLimitMb: DocumentUploadLimitTargetMb
	amountPhp: number
}> {
	const from = normalizeDocumentUploadLimitMb(fromMb)
	const options: Array<{ targetLimitMb: DocumentUploadLimitTargetMb; amountPhp: number }> = []
	for (const target of [DOCUMENT_UPLOAD_LIMIT_MID_MB, DOCUMENT_UPLOAD_LIMIT_MAX_MB] as const) {
		const amountPhp = resolveUploadLimitUpgradePricePhp(from, target)
		if (amountPhp !== null) options.push({ targetLimitMb: target, amountPhp })
	}
	return options
}
