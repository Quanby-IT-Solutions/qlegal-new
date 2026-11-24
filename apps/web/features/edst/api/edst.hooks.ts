import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AppointmentEdstDocument,
	AppointmentEdstDocumentsResponse,
	UpdateAppointmentDocumentEdst,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import {
	sessionStartBlockedByIncompleteEdst,
	sessionStartBlockedByUnreviewedDetails,
} from "@/features/edst/lib/edst-session-start-gate"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see `api` above
const client = orpcClient as any

/** eDST receipts are edited from the appointment page or, for IEN uploads, the upload page. */
export type EdstDocumentsSource = "appointment" | "documentReviewRequest"

export function useEdstDocumentsQuery(
	source: EdstDocumentsSource,
	id: string,
	options?: { enabled?: boolean }
) {
	return useQuery<AppointmentEdstDocumentsResponse>({
		...api[source].listEdstDocuments.queryOptions({ input: { id } }),
		enabled: options?.enabled ?? true,
		staleTime: 30 * 1000,
	})
}

/** True only when stamps exist and at least one BIR receipt is not saved yet. */
export function useSessionStartBlockedByEdst(
	source: EdstDocumentsSource,
	id: string | null | undefined,
	enabled: boolean
) {
	const query = useEdstDocumentsQuery(source, id ?? "", {
		enabled: enabled && Boolean(id),
	})
	if (!enabled || !query.data) return false
	return sessionStartBlockedByIncompleteEdst(query.data.documents)
}

/**
 * SE-1: true while stamped documents exist and the assigned ENP has not saved View
 * Details (`detailsReviewedAt` empty), or a receipt is still unsaved.
 */
export function useSessionStartBlockedByUnreviewedDetails(
	source: EdstDocumentsSource,
	id: string | null | undefined,
	enabled: boolean,
	detailsReviewedAt: string | null | undefined
) {
	const query = useEdstDocumentsQuery(source, id ?? "", {
		enabled: enabled && Boolean(id),
	})
	if (!enabled || !query.data) return false
	return sessionStartBlockedByUnreviewedDetails(query.data.documents, detailsReviewedAt)
}

function stampDetailsReviewedAt<T extends { detailsReviewedAt?: string | null }>(
	previous: T | undefined
): T | undefined {
	if (!previous) return previous
	if (previous.detailsReviewedAt) return previous
	return { ...previous, detailsReviewedAt: new Date().toISOString() }
}

export function useUpdateEdstDocumentMutation(source: EdstDocumentsSource) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateAppointmentDocumentEdst) =>
			client[source].updateDocumentEdst(input) as Promise<AppointmentEdstDocument>,
		onSuccess: (updated, input) => {
			// Patch the open eDST list immediately so Saved badges update without a full refetch wait.
			const listKey =
				source === "appointment"
					? api.appointment.listEdstDocuments.key()
					: api.documentReviewRequest.listEdstDocuments.key()
			queryClient.setQueriesData(
				{ queryKey: listKey },
				(previous: AppointmentEdstDocumentsResponse | undefined) => {
					if (!previous?.documents?.length) return previous
					return {
						...previous,
						documents: previous.documents.map(doc =>
							doc.fileObjectId === updated.fileObjectId ? updated : doc
						),
					}
				}
			)

			// SE-1 stamps `detailsReviewedAt` on save. Open IEN / Start REN read that from the
			// review or appointment query — patch + invalidate so the button unlocks without refresh.
			if (source === "appointment") {
				queryClient.setQueriesData(
					{ queryKey: api.appointment.get.key({ input: { id: input.id } }) },
					stampDetailsReviewedAt
				)
			} else {
				queryClient.setQueriesData(
					{ queryKey: api.documentReviewRequest.get.key({ input: { id: input.id } }) },
					stampDetailsReviewedAt
				)
				queryClient.setQueriesData(
					{ queryKey: api.documentReviewRequest.list.key() },
					(previous: Array<{ id: string; detailsReviewedAt?: string | null }> | undefined) => {
						if (!previous?.length) return previous
						return previous.map(row =>
							row.id === input.id ? (stampDetailsReviewedAt(row) ?? row) : row
						)
					}
				)
			}

			return Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.listEdstDocuments.key() }),
				queryClient.invalidateQueries({
					queryKey: api.documentReviewRequest.listEdstDocuments.key(),
				}),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
			])
		},
	})
}
