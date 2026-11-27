"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	NotarizedDocumentDetail,
	NotarizedDocumentsListQuery,
	NotarizedDocumentsListResult,
	NotarizedRevision,
	PublishRevisionResult,
	RetryScReuploadResult,
	RevisionEditorState,
	RevisionOverrides,
	SaveRevisionDraftResult,
} from "@repo/contracts"

import { getApiUrl } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Shared OpenAPI client loses router inference; hooks retain contract types.
const api = orpc as any

export type NotarizedDocumentsListInput = Partial<NotarizedDocumentsListQuery>

export function useNotarizedDocumentsQuery(input: NotarizedDocumentsListInput) {
	return useQuery<NotarizedDocumentsListResult>({
		...api.notarizedRevisions.list.queryOptions({ input, staleTime: 30 * 1000 }),
		placeholderData: keepPreviousData,
	})
}

export function useNotarizedDocumentQuery(projectId: string) {
	return useQuery<NotarizedDocumentDetail>({
		...api.notarizedRevisions.get.queryOptions({ input: { projectId }, staleTime: 10 * 1000 }),
		retry: false,
	})
}

export function useRevisionEditorStateQuery(revisionId: string | null) {
	return useQuery<RevisionEditorState>({
		...api.notarizedRevisions.getEditorState.queryOptions({
			input: { revisionId: revisionId ?? "" },
			staleTime: Infinity,
		}),
		enabled: Boolean(revisionId),
		retry: false,
		refetchOnWindowFocus: false,
	})
}

function useInvalidateDocuments() {
	const client = useQueryClient()
	return () => client.invalidateQueries({ queryKey: api.notarizedRevisions.key() })
}

export function useCreateRevisionDraft() {
	const invalidate = useInvalidateDocuments()
	return useMutation<NotarizedRevision, Error, { projectId: string }>(
		api.notarizedRevisions.createDraft.mutationOptions({
			retry: false,
			// Fire-and-forget: opening the editor must not wait on list/detail refetches.
			onSuccess: () => {
				void invalidate()
			},
		})
	)
}

export function useSaveRevisionDraft() {
	return useMutation<
		SaveRevisionDraftResult,
		Error,
		{ revisionId: string; draftVersion: number; overrides: RevisionOverrides }
	>(api.notarizedRevisions.saveDraft.mutationOptions({ retry: false }))
}

export function useDiscardRevisionDraft() {
	const invalidate = useInvalidateDocuments()
	return useMutation<{ ok: true }, Error, { revisionId: string; draftVersion: number }>(
		api.notarizedRevisions.discardDraft.mutationOptions({ retry: false, onSuccess: invalidate })
	)
}

export function usePublishRevision() {
	const invalidate = useInvalidateDocuments()
	return useMutation<
		PublishRevisionResult,
		Error,
		{
			revisionId: string
			draftVersion: number
			reason: string
			expectedBaseAccessId: string
			confirmDiffHash: string
		}
	>(api.notarizedRevisions.publish.mutationOptions({ retry: false, onSuccess: invalidate }))
}

export function useRetryScReupload() {
	const invalidate = useInvalidateDocuments()
	return useMutation<RetryScReuploadResult, Error, { projectId: string }>(
		api.notarizedRevisions.retryScReupload.mutationOptions({ retry: false, onSuccess: invalidate })
	)
}

const BASE = "/admin/notarized-documents"

export function revisionBackdropUrl(revisionId: string): string {
	return `${getApiUrl()}${BASE}/revisions/${encodeURIComponent(revisionId)}/backdrop.pdf`
}

export function revisionPreviewUrl(revisionId: string): string {
	return `${getApiUrl()}${BASE}/revisions/${encodeURIComponent(revisionId)}/preview.pdf`
}

export function versionPdfUrl(projectId: string, accessId: string, download = false): string {
	const path = `${BASE}/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(accessId)}/pdf`
	return `${getApiUrl()}${path}${download ? "?download=1" : ""}`
}

/** A binary route failed; `status` 429 is the preview limit. */
export class RevisionPdfError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message)
		this.name = "RevisionPdfError"
	}
}

/** GET a PDF with the session cookie. The bytes stay in memory; nothing is cached. */
export async function fetchRevisionPdf(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
	const response = await fetch(url, { credentials: "include", cache: "no-store", signal })
	if (!response.ok) {
		let message = "The PDF could not be loaded."
		try {
			const body = (await response.json()) as { message?: unknown }
			if (typeof body.message === "string" && body.message.trim()) message = body.message
		} catch {
			// Not JSON: keep the generic message.
		}
		throw new RevisionPdfError(message, response.status)
	}
	return response.arrayBuffer()
}
