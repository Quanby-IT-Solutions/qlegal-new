/** Query flag: ENP opens upload detail → claim (if open) → send-quote dialog. */
export const DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM = "claimAndQuote"
/** The client's share-link secret: lets their chosen notary claim through a deck reservation. */
export const DOCUMENT_REVIEW_CLAIM_TOKEN_PARAM = "claimToken"

export function buildDocumentReviewClaimAndQuotePath(
	reviewRequestId: string,
	claimToken?: string | null
): string {
	const id = reviewRequestId.trim()
	const base = `/upload-document/${id}?${DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM}=1`
	const token = claimToken?.trim()
	return token ? `${base}&${DOCUMENT_REVIEW_CLAIM_TOKEN_PARAM}=${encodeURIComponent(token)}` : base
}

/** Absolute URL for QR / clipboard. Prefer browser origin so local/staging/prod stay correct. */
export function buildDocumentReviewClaimAndQuoteUrl(
	reviewRequestId: string,
	origin?: string | null,
	claimToken?: string | null
): string {
	const path = buildDocumentReviewClaimAndQuotePath(reviewRequestId, claimToken)
	const base = (origin ?? (typeof window !== "undefined" ? window.location.origin : ""))
		.trim()
		.replace(/\/$/, "")
	return base ? `${base}${path}` : path
}

export function documentReviewClaimTokenFrom(
	searchParams: URLSearchParams | null | undefined
): string | undefined {
	const raw = searchParams?.get(DOCUMENT_REVIEW_CLAIM_TOKEN_PARAM)?.trim()
	return raw ? raw : undefined
}

export function documentReviewClaimAndQuoteRequested(
	searchParams: URLSearchParams | null | undefined
): boolean {
	const raw = searchParams?.get(DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM)?.trim()
	return raw === "1" || raw === "true"
}
