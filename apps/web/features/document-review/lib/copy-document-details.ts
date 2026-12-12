import type { DocumentNotarizationMode } from "@repo/contracts"

import {
	copyEligibleNotarizationDetails,
	resolveNotarizationDocumentDetails,
	type NotarizationDocumentDetails,
} from "./notarization-request-details"
import {
	copyEligibleUploadDocumentDraft,
	resolveUploadDocumentDraft,
	type UploadDocumentDraft,
	type UploaderIdentity,
} from "./upload-document-draft"

export interface CopyDocumentDetailsSnapshot {
	targetId: string
	/** What the target held before the copy; undefined when it had nothing stored. */
	details: NotarizationDocumentDetails | undefined
	draft: UploadDocumentDraft | undefined
}

/**
 * "Copy details from document X": one-shot copy of the notarial act, document type, purpose,
 * who signs, meeting mode and signers (including "I'm not a signer") into one document.
 * Returns the new maps and a snapshot so the copy can be undone.
 */
export function copyDocumentDetailsFrom(input: {
	sourceId: string
	targetId: string
	detailsByFile: Record<string, NotarizationDocumentDetails>
	draftsByFile: Record<string, UploadDocumentDraft>
	uploader: UploaderIdentity
	lockedMode?: DocumentNotarizationMode | null
}): {
	detailsByFile: Record<string, NotarizationDocumentDetails>
	draftsByFile: Record<string, UploadDocumentDraft>
	snapshot: CopyDocumentDetailsSnapshot
} {
	const lockedMode = input.lockedMode ?? null
	const snapshot: CopyDocumentDetailsSnapshot = {
		targetId: input.targetId,
		details: input.detailsByFile[input.targetId],
		draft: input.draftsByFile[input.targetId],
	}
	if (input.sourceId === input.targetId) {
		return { detailsByFile: input.detailsByFile, draftsByFile: input.draftsByFile, snapshot }
	}
	const sourceDetails = resolveNotarizationDocumentDetails(input.detailsByFile, input.sourceId)
	const sourceDraft = resolveUploadDocumentDraft(
		input.draftsByFile,
		input.sourceId,
		input.uploader,
		lockedMode
	)
	return {
		detailsByFile: {
			...input.detailsByFile,
			[input.targetId]: copyEligibleNotarizationDetails(sourceDetails),
		},
		draftsByFile: {
			...input.draftsByFile,
			[input.targetId]: copyEligibleUploadDocumentDraft(sourceDraft, {
				uploader: input.uploader,
				lockedMode,
			}),
		},
		snapshot,
	}
}

/** Undo for one document: put back what it held before, or drop the entry if it had none. */
export function restoreDocumentEntry<T>(
	byFile: Record<string, T>,
	targetId: string,
	previous: T | undefined
): Record<string, T> {
	const next = { ...byFile }
	if (previous === undefined) delete next[targetId]
	else next[targetId] = previous
	return next
}

/**
 * The earlier documents a card can copy from, by name: on document N only documents 1..N-1.
 * Empty on the first document (or when the target is not in the list), so the card hides it.
 */
export function copySourceOptions(
	documents: ReadonlyArray<{ fileObjectId: string; displayName?: string | null }>,
	targetId: string
): { id: string; label: string }[] {
	const targetIndex = documents.findIndex(document => document.fileObjectId === targetId)
	if (targetIndex < 1) return []
	return documents.slice(0, targetIndex).map((document, index) => ({
		id: document.fileObjectId,
		label: document.displayName?.trim() || `Document ${index + 1}`,
	}))
}
