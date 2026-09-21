"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateMyTicketInput,
	ListMyTicketsInput,
	ListMyTicketsResult,
	MyTicketDetail,
	Ticket,
	TicketAnalyticsInput,
	TicketAnalyticsMineResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useMyTicketsQuery(input: ListMyTicketsInput) {
	return useQuery<ListMyTicketsResult>({
		...api.ticket.listMine.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useMyTicketQuery(id: number | null) {
	return useQuery<MyTicketDetail>({
		...api.ticket.getMine.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && Number(id) > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useMyTicketAnalyticsQuery(input: TicketAnalyticsInput, enabled = true) {
	return useQuery<TicketAnalyticsMineResult>({
		...api.ticket.analyticsMine.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
		enabled,
	})
}

export function useSubmitMyTicketMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateMyTicketInput) =>
			(
				orpcClient as {
					ticket: { submitMine: (input: CreateMyTicketInput) => Promise<Ticket> }
				}
			).ticket.submitMine(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.ticket.listMine.key() })
			await queryClient.invalidateQueries({ queryKey: api.ticket.analyticsMine.key() })
		},
	})
}
