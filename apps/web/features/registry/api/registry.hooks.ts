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
		mutationFn: async (actIds: string[]) => {
			const result = await (orpcClient as any).registry.bulkScSync({ actIds })
			const failed = (result?.results ?? []).filter(
				(r: { success: boolean }) => !r.success
			) as Array<{ actId: string; error: string | null }>
			if (failed.length === actIds.length) {
				const msg = failed.find(r => r.error?.trim())?.error?.trim()
				throw new Error(msg || "SC sync failed")
			}
			return result
		},
		onSettled: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.registry.list.key(),
			})
		},
	})
}

export function useRegistryRefreshNotarizedDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (actId: string) =>
			(orpcClient as any).registry.refreshNotarizedDocument({ id: actId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.registry.list.key(),
			})
		},
	})
}
