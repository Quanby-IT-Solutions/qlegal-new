import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { Appointment } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useAppointmentsQuery() {
	return useQuery({
		...api.appointment.list.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAppointmentStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			status: Appointment["status"]
			declineReason?: string
		}) => (orpcClient as any).appointment.updateStatus(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export type { Appointment }
