import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateFilterTermInput,
	FilterTerm,
	FilterTermListResult,
	ListFilterTermsInput,
	SetFilterTermActiveInput,
	UpdateFilterTermInput,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap.
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap.
const client = orpcClient as any

export function useFilterTermsAdminQuery(input: ListFilterTermsInput) {
	return useQuery<FilterTermListResult>({
		...api.contentFilter.list.queryOptions({ input }),
		staleTime: 15 * 1000,
	})
}

export function useCreateFilterTermMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateFilterTermInput) =>
			client.contentFilter.create(input) as Promise<FilterTerm>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.contentFilter.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.message.getFilterTerms.key() })
		},
	})
}

export function useUpdateFilterTermMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateFilterTermInput) =>
			client.contentFilter.update(input) as Promise<FilterTerm>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.contentFilter.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.message.getFilterTerms.key() })
		},
	})
}

export function useSetFilterTermActiveMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetFilterTermActiveInput) =>
			client.contentFilter.setActive(input) as Promise<FilterTerm>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.contentFilter.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.message.getFilterTerms.key() })
		},
	})
}

export function useDeleteFilterTermMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) => client.contentFilter.delete({ id }) as Promise<{ ok: true }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.contentFilter.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.message.getFilterTerms.key() })
		},
	})
}
