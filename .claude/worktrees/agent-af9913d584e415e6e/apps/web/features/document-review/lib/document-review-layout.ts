export type DocumentReviewLayout = "list" | "grid"

const STORAGE_KEY = "qlegal-document-review-layout"

export function readDocumentReviewLayout(): DocumentReviewLayout {
	if (typeof window === "undefined") return "list"
	const stored = window.localStorage.getItem(STORAGE_KEY)
	return stored === "grid" ? "grid" : "list"
}

export function writeDocumentReviewLayout(layout: DocumentReviewLayout): void {
	if (typeof window === "undefined") return
	window.localStorage.setItem(STORAGE_KEY, layout)
}
