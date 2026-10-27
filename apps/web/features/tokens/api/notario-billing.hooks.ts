"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	ListMyNotarioBillingInvoicesResult,
	ReportNotarioBillingPaymentInput,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const notarioBillingApi = () => (orpcClient as any).notarioBilling

export function useNotarioBillingInvoicesQuery(enabled = true, limit = 12) {
	return useQuery<ListMyNotarioBillingInvoicesResult>({
		queryKey: ["notario-billing", "invoices", limit],
		queryFn: () => notarioBillingApi().listMyInvoices({ limit }),
		enabled,
		staleTime: 60_000,
	})
}

export function useReportNotarioBillingPaymentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: ReportNotarioBillingPaymentInput) =>
			notarioBillingApi().reportPayment(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["notario-billing", "invoices"] })
		},
	})
}

/** Refresh the invoice list when billing pushes an update over the socket. */
export function useNotarioBillingRealtimeSync(enabled = true) {
	const queryClient = useQueryClient()
	React.useEffect(() => {
		if (!enabled) return
		return subscribeQlegalEvent("notario-billing:invoice-updated", () => {
			void queryClient.invalidateQueries({ queryKey: ["notario-billing", "invoices"] })
		})
	}, [enabled, queryClient])
}
