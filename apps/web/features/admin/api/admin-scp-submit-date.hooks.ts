import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { ScpEnbSubmitSchedule } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useScpEnbSubmitScheduleQuery() {
	return useQuery<ScpEnbSubmitSchedule>({
		...api.registry.getScpEnbSubmitSchedule.queryOptions({ staleTime: 15 * 1000 }),
	})
}

export function useSetScpEnbSubmitScheduleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { enabledOn: string | null }): Promise<ScpEnbSubmitSchedule> =>
			(orpcClient as any).registry.setScpEnbSubmitSchedule(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.registry.getScpEnbSubmitSchedule.key(),
			})
		},
	})
}
