import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { Wallet, WalletListLedgerResult } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

function invalidateWalletRelatedQueries(queryClient: ReturnType<typeof useQueryClient>) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["wallet"] }),
		queryClient.invalidateQueries({
			predicate: query => {
				const key = JSON.stringify(query.queryKey)
				return (
					key.includes("getBookingQuotePaymentStatus") ||
					key.includes("getMeetingPaymentStatus") ||
					key.includes("appointment.get") ||
					key.includes("appointment.list")
				)
			},
		}),
	])
}

export function useWalletQuery(enabled = true) {
	return useQuery({
		queryKey: ["wallet"],
		enabled,
		queryFn: async () => (orpcClient as any).wallet.get() as Promise<Wallet>,
	})
}

export function useWalletLedgerQuery(enabled = true, limit = 50) {
	return useQuery({
		queryKey: ["wallet", "ledger", limit],
		enabled,
		queryFn: async () =>
			(orpcClient as any).wallet.listLedger({ limit }) as Promise<WalletListLedgerResult>,
	})
}

export function useRequestWalletRefundMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (amountPhp?: number) =>
			(orpcClient as any).wallet.requestRefund(
				amountPhp !== undefined ? { amountPhp } : {}
			) as Promise<{
				requestedPhp: number
				availableBalancePhp: number
				refundRequestIds: string[]
			}>,
		onSuccess: async () => {
			await invalidateWalletRelatedQueries(queryClient)
		},
	})
}
