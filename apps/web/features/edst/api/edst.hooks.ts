import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AppointmentEdstDocument,
	AppointmentEdstDocumentsResponse,
	UpdateAppointmentDocumentEdst,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see `api` above
const client = orpcClient as any

/** eDST receipts are edited from the appointment page or, for IEN uploads, the upload page. */
export type EdstDocumentsSource = "appointment" | "documentReviewRequest"

export function useEdstDocumentsQuery(source: EdstDocumentsSource, id: string) {
	return useQuery<AppointmentEdstDocumentsResponse>({
		...api[source].listEdstDocuments.queryOptions({ input: { id } }),
		staleTime: 30 * 1000,
	})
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
