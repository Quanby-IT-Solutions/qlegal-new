/** Full-page Send quote screen for a document review request (ENP side). */
export function sendQuoteHref(reviewRequestId: string): `/upload-document/${string}/send-quote` {
	return `/upload-document/${encodeURIComponent(reviewRequestId)}/send-quote`
}

/** Detail page the Send quote screen returns to. */
export function reviewRequestDetailHref(reviewRequestId: string): `/upload-document/${string}` {
	return `/upload-document/${encodeURIComponent(reviewRequestId)}`
}
