import { availableDocumentsHref } from "@/features/available-documents/lib/available-documents-route"

/** Query flag on legacy claim links. ENPs are redirected to Available Documents. */
export const DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM = "claimAndQuote"
/** The client's share-link secret. Claim no longer requires it; kept for old links. */
export const DOCUMENT_REVIEW_CLAIM_TOKEN_PARAM = "claimToken"

/** Notary share links open Available Documents, the only claim entry. */
export function buildDocumentReviewClaimAndQuotePath(
	reviewRequestId: string,
	_claimToken?: string | null
): string {
	return availableDocumentsHref(reviewRequestId)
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
