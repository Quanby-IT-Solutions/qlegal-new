import {
	isDocumentInstrumentSelectionValid,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"

import type { UploadedDocument } from "../components/documents-upload-step"

export interface UploadedDocumentTypeGroup {
	/** Resolved instrument title, or empty string for unassigned. */
	documentType: string
	documents: UploadedDocument[]
}

export function resolveUploadedDocumentType(doc: UploadedDocument): string {
	return resolveDocumentInstrumentTitle(doc.instrumentSelected, doc.instrumentCustomTitle).trim()
}

/** Group uploaded files by resolved document type so identical types share one section. */
export function groupUploadedDocumentsByType(
	documents: UploadedDocument[]
): UploadedDocumentTypeGroup[] {
	const order: string[] = []
	const byType = new Map<string, UploadedDocument[]>()

	for (const doc of documents) {
		const key = resolveUploadedDocumentType(doc) || ""
		if (!byType.has(key)) {
			order.push(key)
			byType.set(key, [])
		}
		byType.get(key)!.push(doc)
	}

	return order.map(documentType => ({
		documentType,
		documents: byType.get(documentType) ?? [],
	}))
}

export function allUploadedDocumentsHaveTypes(documents: UploadedDocument[]): boolean {
	return (
		documents.length > 0 &&
		documents.every(doc =>
			isDocumentInstrumentSelectionValid(doc.instrumentSelected, doc.instrumentCustomTitle)
		)
	)
}

/** Unique instrument titles in upload order — used as the review request title. */
export function resolveUploadRequestTitle(documents: UploadedDocument[]): string {
	const seen = new Set<string>()
	const titles: string[] = []
	for (const doc of documents) {
		const title = resolveUploadedDocumentType(doc)
		if (!title || seen.has(title)) continue
		seen.add(title)
		titles.push(title)
	}
	return titles.join(" · ")
}
