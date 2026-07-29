import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	FirmCreditTopUpPaymentStatus,
	FirmCreditTopUpRequest,
	FirmCreditsMine,
	FirmWallet,
	FirmWalletLedgerEntry,
	MeetingPaymentBrands,
	SubOrg,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type FirmCreditsClient = {
	firmCredits: {
		requestTopUp: (input: {
			credits: number
			note?: string
		}) => Promise<FirmCreditTopUpRequest>
		listMyTopUpRequests: (input: {
			limit?: number
		}) => Promise<{ items: FirmCreditTopUpRequest[] }>
		getTopUpPaymentStatus: (input: {
			requestId: string
		}) => Promise<FirmCreditTopUpPaymentStatus>
		listTopUpPaymentBrands: (input: { requestId: string }) => Promise<MeetingPaymentBrands>
		startTopUpCheckout: (input: {
			requestId: string
			paymentOptionCode?: string
		}) => Promise<FirmCreditTopUpPaymentStatus>
		submitTopUpPayment: (input: {
			requestId: string
			paymentReference: string
		}) => Promise<FirmCreditTopUpRequest>
		cancelTopUpRequest: (input: { requestId: string }) => Promise<FirmCreditTopUpRequest>
	}
	admin: {
		ensureFirmCredits: (input: { subOrgId: string }) => Promise<FirmWallet>
		topUpFirmCredits: (input: {
			subOrgId: string
			credits: number
			note?: string
		}) => Promise<FirmWallet>
		listFirmCreditTopUpRequests: (input: {
			status?: string
			limit?: number
		}) => Promise<{ items: FirmCreditTopUpRequest[] }>
		quoteFirmCreditTopUpRequest: (input: {
			requestId: string
			amountPhp: number
			quotedCredits?: number
			note?: string
		}) => Promise<FirmCreditTopUpRequest>
		confirmFirmCreditTopUpPayment: (input: {
			requestId: string
		}) => Promise<FirmCreditTopUpRequest>
		rejectFirmCreditTopUpRequest: (input: {
			requestId: string
			reason: string
		}) => Promise<FirmCreditTopUpRequest>
	}
}

const client = orpcClient as FirmCreditsClient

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

export function useFirmCreditsMyTopUpRequestsQuery(limit = 50) {
	return useQuery<{ items: FirmCreditTopUpRequest[] }>({
		queryKey: ["firmCredits", "myTopUpRequests", limit],
		queryFn: () => client.firmCredits.listMyTopUpRequests({ limit }),
		staleTime: 15 * 1000,
		refetchInterval: query => {
			const rows = query.state.data?.items
			if (
				!rows?.some(
					row =>
						row.status === "awaiting_payment" ||
						row.status === "payment_submitted"
				)
			) {
				return false
			}
			return 5_000
		},
	})
}

/** After AltPayNet redirects back to /admin/firm-credits?payment=return&requestId=… */
export function useFirmCreditTopUpPaymentReturnFromAltPayNet(
	onSynced?: (requestId: string) => void
) {
	const queryClient = useQueryClient()
	const onSyncedRef = React.useRef(onSynced)

	React.useEffect(() => {
		onSyncedRef.current = onSynced
	}, [onSynced])

	const refetchList = React.useCallback(async () => {
		await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		await queryClient.invalidateQueries({ queryKey: api.firmCredits.getMine.key() })
		const requestId = new URLSearchParams(window.location.search).get("requestId")?.trim()
		if (requestId) {
			await queryClient.invalidateQueries({
				queryKey: ["firmCredits", "topUpPaymentStatus", requestId],
			})
			onSyncedRef.current?.(requestId)
		}
	}, [queryClient])

	useTlpePaymentReturnRefetch(refetchList, "/admin/firm-credits")
}

export function useFirmCreditTopUpPaymentStatusQuery(requestId: string | undefined) {
	return useQuery({
		queryKey: ["firmCredits", "topUpPaymentStatus", requestId],
		queryFn: () => client.firmCredits.getTopUpPaymentStatus({ requestId: requestId! }),
		enabled: Boolean(requestId),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			return unpaidTlpePaymentPollMs(query.state.data as FirmCreditTopUpPaymentStatus | undefined)
		},
	})
}

export function useFirmCreditTopUpPaymentBrandsQuery(requestId: string | undefined) {
	return useQuery<MeetingPaymentBrands>({
		queryKey: ["firmCredits", "topUpPaymentBrands", requestId],
		queryFn: () => client.firmCredits.listTopUpPaymentBrands({ requestId: requestId! }),
		enabled: Boolean(requestId),
		staleTime: 60 * 1000,
	})
}

export function useCreateFirmCreditTopUpPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { paymentOptionCode?: string }) =>
			client.firmCredits.startTopUpCheckout({
				requestId,
				paymentOptionCode: input?.paymentOptionCode,
			}),
		onSuccess: async data => {
			queryClient.setQueryData(["firmCredits", "topUpPaymentStatus", requestId], data)
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		},
	})
}

export function useRequestFirmCreditsTopUpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { credits: number; note?: string }) =>
			client.firmCredits.requestTopUp(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.getMine.key() })
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.listMyLedger.key() })
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		},
	})
}

export function useSubmitFirmCreditsTopUpPaymentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { requestId: string; paymentReference: string }) =>
			client.firmCredits.submitTopUpPayment(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		},
	})
}

export function useCancelFirmCreditsTopUpRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (requestId: string) =>
			client.firmCredits.cancelTopUpRequest({ requestId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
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

export function useAdminFirmCreditTopUpRequestsQuery(status: "open" | "all" = "open") {
	return useQuery<{ items: FirmCreditTopUpRequest[] }>({
		queryKey: ["admin", "firmCreditTopUpRequests", status],
		queryFn: () => client.admin.listFirmCreditTopUpRequests({ status, limit: 50 }),
		staleTime: 15 * 1000,
		retry: 1,
	})
}

export function useEnsureFirmCreditsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (subOrgId: string) => client.admin.ensureFirmCredits({ subOrgId }),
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
			client.admin.topUpFirmCredits(input),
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

export function useQuoteFirmCreditTopUpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			requestId: string
			amountPhp: number
			quotedCredits?: number
			note?: string
		}) => client.admin.quoteFirmCreditTopUpRequest(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["admin", "firmCreditTopUpRequests"] })
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		},
	})
}

export function useConfirmFirmCreditTopUpPaymentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (requestId: string) =>
			client.admin.confirmFirmCreditTopUpPayment({ requestId }),
		onSuccess: async data => {
			await queryClient.invalidateQueries({ queryKey: ["admin", "firmCreditTopUpRequests"] })
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
			await queryClient.invalidateQueries({
				queryKey: api.admin.getFirmCredits.key({ input: { subOrgId: data.subOrgId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.getMine.key() })
			await queryClient.invalidateQueries({ queryKey: api.firmCredits.listMyLedger.key() })
		},
	})
}

export function useRejectFirmCreditTopUpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { requestId: string; reason: string }) =>
			client.admin.rejectFirmCreditTopUpRequest(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["admin", "firmCreditTopUpRequests"] })
			await queryClient.invalidateQueries({ queryKey: ["firmCredits", "myTopUpRequests"] })
		},
	})
}

export type {
	FirmCreditTopUpRequest,
	FirmCreditsMine,
	FirmWallet,
	FirmWalletLedgerEntry,
	SubOrg,
}
