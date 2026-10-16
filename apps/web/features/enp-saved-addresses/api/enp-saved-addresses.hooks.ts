import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { EnpSavedAddress } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function enpSavedAddressesQueryKey() {
	return api.enpSavedAddress.listMine.queryOptions({}).queryKey
}

export function useEnpSavedAddressesQuery(options?: { enabled?: boolean }) {
	return useQuery<EnpSavedAddress[]>({
		...api.enpSavedAddress.listMine.queryOptions({}),
		enabled: options?.enabled ?? true,
		staleTime: 0,
	})
}

export function useRemoveEnpSavedAddressMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(orpcClient as any).enpSavedAddress.delete({ id }) as Promise<{ ok: true; id: string }>,
		onMutate: async id => {
			await queryClient.cancelQueries({ queryKey: enpSavedAddressesQueryKey() })
			const previous =
				queryClient.getQueryData<EnpSavedAddress[]>(enpSavedAddressesQueryKey()) ?? []
			queryClient.setQueryData(
				enpSavedAddressesQueryKey(),
				previous.filter(a => a.id !== id)
			)
			return { previous }
		},
		onError: (_error, _id, context) => {
			if (context?.previous) queryClient.setQueryData(enpSavedAddressesQueryKey(), context.previous)
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: enpSavedAddressesQueryKey() })
		},
	})
}
