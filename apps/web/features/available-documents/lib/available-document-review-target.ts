import type { EnpReviewDocumentTarget } from "@/features/document-review/components/enp-review-document-dialog"

/** A file on the review request, the same shape Review already opens. */
export interface AvailableDocumentReviewFile {
	documentKey?: string | null
	fileObjectId?: string | null
	displayName?: string | null
	removedAt?: string | null
}

/**
 * Pick the file the Available Documents Review button opens.
 * Matches the row's document, then falls back to the first file still on the request.
 */
export function availableDocumentReviewTarget(
	files: readonly AvailableDocumentReviewFile[] | null | undefined,
	row: { documentKey: string; documentName: string }
): EnpReviewDocumentTarget | null {
	const active = (files ?? []).filter(file => !file.removedAt && file.fileObjectId?.trim())
	const byKey = active.find(file => file.documentKey?.trim() === row.documentKey)
	const byName = active.find(file => (file.displayName?.trim() || "") === row.documentName)
	const match = byKey ?? byName ?? active[0]
	const fileObjectId = match?.fileObjectId?.trim()
	if (!fileObjectId) return null
	return {
		fileObjectId,
		displayName: match?.displayName?.trim() || row.documentName,
	}
}
