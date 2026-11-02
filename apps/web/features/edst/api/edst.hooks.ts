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

export function useUpdateEdstDocumentMutation(source: EdstDocumentsSource) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateAppointmentDocumentEdst) =>
			client[source].updateDocumentEdst(input) as Promise<AppointmentEdstDocument>,
		onSuccess: () =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.listEdstDocuments.key() }),
				queryClient.invalidateQueries({
					queryKey: api.documentReviewRequest.listEdstDocuments.key(),
				}),
			]),
	})
}
