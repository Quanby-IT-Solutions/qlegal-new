import type { DocumentReviewRequest } from "@repo/contracts"

type SearchableReview = Pick<
	DocumentReviewRequest,
	"title" | "clientName" | "clientEmail" | "enpName"
> & {
	files: Pick<DocumentReviewRequest["files"][number], "displayName" | "documentType">[]
}

function normalize(value: string): string {
	return value
		.toLocaleLowerCase()
		.normalize("NFKD")
		.replace(/\p{Diacritic}/gu, "")
}

/**
 * Whether an upload matches what the notary typed.
 *
 * Every word has to appear somewhere — in the title, either party's name, the client's
 * email, or a file's name or document type — so "corda deed" finds Joshua Corda's Deed of
 * Absolute Sale without the words having to sit next to each other.
 */
export function matchesDocumentReviewSearch(request: SearchableReview, query: string): boolean {
	const terms = normalize(query).split(/\s+/).filter(Boolean)
	if (terms.length === 0) return true

	const haystack = normalize(
		[
			request.title,
			request.clientName,
			request.clientEmail ?? "",
			request.enpName ?? "",
			...request.files.flatMap(f => [f.displayName ?? "", f.documentType ?? ""]),
		].join(" ")
	)

	return terms.every(term => haystack.includes(term))
}
