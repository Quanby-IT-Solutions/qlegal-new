"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	DeleteTlpeSavedCardResult,
	ListTlpeSavedCardsResult,
	StartTlpeCardRegistrationResult,
	TlpeSavedCard,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function savedCardsApi() {
	return (orpcClient as any).tlpeSavedCards
}

export function useTlpeSavedCardsQuery(enabled = true) {
	return useQuery<ListTlpeSavedCardsResult>({
		...api.tlpeSavedCards.list.queryOptions({
			staleTime: 30_000,
			refetchOnWindowFocus: true,
		}),
		enabled,
	})
}

export function useStartTlpeCardRegistrationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () =>
			savedCardsApi().startRegistration() as Promise<StartTlpeCardRegistrationResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.tlpeSavedCards.list.key() })
		},
	})
}

export function useDeleteTlpeSavedCardMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			savedCardsApi().delete({ id }) as Promise<DeleteTlpeSavedCardResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.tlpeSavedCards.list.key() })
		},
	})
}

export function useSetDefaultTlpeSavedCardMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			savedCardsApi().setDefault({ id }) as Promise<TlpeSavedCard>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.tlpeSavedCards.list.key() })
		},
	})
}
