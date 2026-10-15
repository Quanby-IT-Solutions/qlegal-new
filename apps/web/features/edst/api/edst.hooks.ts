import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AppointmentEdstDocument,
	AppointmentEdstDocumentsResponse,
	UpdateAppointmentDocumentEdst,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useAppointmentEdstDocumentsQuery(appointmentId: string, enabled: boolean) {
	return useQuery<AppointmentEdstDocumentsResponse>({
		...api.appointment.listEdstDocuments.queryOptions({ input: { id: appointmentId } }),
		enabled,
		staleTime: 30 * 1000,
	})
}

export function useUpdateAppointmentDocumentEdstMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateAppointmentDocumentEdst) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see `api` above
			(orpcClient as any).appointment.updateDocumentEdst(input) as Promise<AppointmentEdstDocument>,
		onSuccess: (_data, variables) =>
			queryClient.invalidateQueries({
				queryKey: api.appointment.listEdstDocuments.queryKey({ input: { id: variables.id } }),
			}),
	})
}
