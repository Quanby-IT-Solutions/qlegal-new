/** Query flag: ENP opens upload detail → claim (if open) → send-quote dialog. */
export const DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM = "claimAndQuote"

export function buildDocumentReviewClaimAndQuotePath(reviewRequestId: string): string {
	const id = reviewRequestId.trim()
	return `/upload-document/${id}?${DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM}=1`
}

/** Absolute URL for QR / clipboard. Prefer browser origin so local/staging/prod stay correct. */
export function buildDocumentReviewClaimAndQuoteUrl(
	reviewRequestId: string,
	origin?: string | null
): string {
	const path = buildDocumentReviewClaimAndQuotePath(reviewRequestId)
	const base = (origin ?? (typeof window !== "undefined" ? window.location.origin : ""))
		.trim()
		.replace(/\/$/, "")
	return base ? `${base}${path}` : path
}

export function documentReviewClaimAndQuoteRequested(
	searchParams: URLSearchParams | null | undefined
): boolean {
	const raw = searchParams?.get(DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM)?.trim()
	return raw === "1" || raw === "true"
}
