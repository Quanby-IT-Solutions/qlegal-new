import type { UploadedDocument } from "../components/documents-upload-step"

function stripPdfExtension(name: string): string {
	return name.replace(/\.pdf$/i, "").trim()
}

/** True when the client has attached at least one file ready to submit. */
export function hasUploadedDocuments(documents: UploadedDocument[]): boolean {
	return documents.length > 0
}

/** Request title derived from uploaded filenames until the ENP classifies documents. */
export function resolveUploadRequestTitle(documents: UploadedDocument[]): string {
	if (documents.length === 0) return ""

	if (documents.length === 1) {
		const name = stripPdfExtension(documents[0]!.displayName)
		return name || "Document upload"
	}

	const first = stripPdfExtension(documents[0]!.displayName) || "Document"
	return `${first} + ${documents.length - 1} more`
}
