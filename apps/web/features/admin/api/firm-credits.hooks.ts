import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	FirmCreditsMine,
	FirmWallet,
	FirmWalletLedgerEntry,
	SubOrg,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useFirmCreditsMineQuery() {
	return useQuery<FirmCreditsMine>({
		...api.firmCredits.getMine.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useFirmCreditsMyLedgerQuery(limit = 50) {
	return useQuery<{ items: FirmWalletLedgerEntry[] }>({
		...api.firmCredits.listMyLedger.queryOptions({
			input: { limit },
			staleTime: 30 * 1000,
		}),
	})
}

export function useRequestFirmCreditsTopUpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { credits: number; note?: string }) =>
			(
				orpcClient as {
					firmCredits: {
						requestTopUp: (input: {
							credits: number
							note?: string
						}) => Promise<{ ok: true; subOrgId: string; requestedCredits: number }>
					}
				}
			).firmCredits.requestTopUp(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.getMine.key() })
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.listMyLedger.key() })
		},
	})
}

export function useAdminFirmCreditsQuery(subOrgId: string | null) {
	return useQuery<FirmWallet | null>({
		...api.admin.getFirmCredits.queryOptions({
			input: { subOrgId: subOrgId ?? "" },
			staleTime: 30 * 1000,
			enabled: Boolean(subOrgId),
		}),
	})
}

export function useAdminFirmCreditsLedgerQuery(subOrgId: string | null, limit = 50) {
	return useQuery<{ items: FirmWalletLedgerEntry[] }>({
		...api.admin.listFirmCreditsLedger.queryOptions({
			input: { subOrgId: subOrgId ?? "", limit },
			staleTime: 30 * 1000,
			enabled: Boolean(subOrgId),
		}),
	})
}

export function useEnsureFirmCreditsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (subOrgId: string) =>
			(
				orpcClient as {
					admin: { ensureFirmCredits: (input: { subOrgId: string }) => Promise<FirmWallet> }
				}
			).admin.ensureFirmCredits({ subOrgId }),
		onSuccess: async (_data, subOrgId) => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.getFirmCredits.key({ input: { subOrgId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.getMine.key() })
		},
	})
}

export function useTopUpFirmCreditsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { subOrgId: string; credits: number; note?: string }) =>
			(
				orpcClient as {
					admin: {
						topUpFirmCredits: (input: {
							subOrgId: string
							credits: number
							note?: string
						}) => Promise<FirmWallet>
					}
				}
			).admin.topUpFirmCredits(input),
		onSuccess: async (_data, input) => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.getFirmCredits.key({ input: { subOrgId: input.subOrgId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.admin.listFirmCreditsLedger.key({ input: { subOrgId: input.subOrgId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.getMine.key() })
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.listMyLedger.key() })
		},
	})
}

export type { FirmCreditsMine, FirmWallet, FirmWalletLedgerEntry, SubOrg }
