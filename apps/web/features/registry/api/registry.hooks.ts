import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useRegistryActsQuery(enabled: boolean) {
	return useQuery({
		...api.registry.list.queryOptions({
			staleTime: 30 * 1000,
		}),
		enabled,
	})
}

export function useRegistryBulkScSyncMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (actIds: string[]) => (orpcClient as any).registry.bulkScSync({ actIds }),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useRegistryRefreshNotarizedPdfMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(orpcClient as any).registry.refreshNotarizedPdf({ id }) as Promise<unknown>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}
