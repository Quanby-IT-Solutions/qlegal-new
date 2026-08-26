import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateCtcPaymentResult,
	CtcPaymentStatus,
	EnbAccessRequest,
	EnbEntryLookupResult,
	GrantedEnbScopedEntry,
	LookupEnbEntryForAccess,
	MeetingPaymentBrands,
	SubmitVirtualEnbAccessRequest,
	ViewGrantedEnbResult,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { TLPE_UNPAID_LIST_POLL_MS, unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useEnbAccessMyRequestsQuery(enabled = true) {
	return useQuery<EnbAccessRequest[]>({
		...api.enbAccess.listMyRequests.queryOptions({
			staleTime: 0,
			refetchOnWindowFocus: true,
			refetchOnMount: "always",
		}),
		enabled,
		refetchInterval: query => {
			const rows = query.state.data as EnbAccessRequest[] | undefined
			const hasUnpaidOnline = rows?.some(
				row =>
					row.requesterPaymentMethod === "online" &&
					row.outcome === "pending" &&
					row.ctcPaymentStatus !== "succeeded"
			)
			if (!hasUnpaidOnline) return false
			return TLPE_UNPAID_LIST_POLL_MS
		},
	})
}

/** After AltPayNet redirects back to /enb-access?payment=return&requestId=… */
export function useEnbAccessPaymentReturnFromAltPayNet(onSynced?: (requestId: string) => void) {
	const queryClient = useQueryClient()
	const searchParams = useSearchParams()
	const onSyncedRef = React.useRef(onSynced)

	React.useEffect(() => {
		onSyncedRef.current = onSynced
	}, [onSynced])

	const returnRequestId =
		searchParams.get("payment") === "return" ? (searchParams.get("requestId")?.trim() ?? "") : ""

	const refetchList = React.useCallback(async () => {
		await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
		const requestId = new URLSearchParams(window.location.search).get("requestId")?.trim()
		if (requestId) onSyncedRef.current?.(requestId)
	}, [queryClient])

	useTlpePaymentReturnRefetch(refetchList, "/enb-access")

	return { returnRequestId }
}

export function useLookupEnbEntryMutation() {
	return useMutation({
		mutationFn: async (input: LookupEnbEntryForAccess) => {
			const result = await (orpcClient as any).enbAccess.lookupEntry(input)
			return result as EnbEntryLookupResult
		},
	})
}

export function useSubmitVirtualEnbAccessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SubmitVirtualEnbAccessRequest) => {
			const result = await (orpcClient as any).enbAccess.submitVirtualRequest(input)
			return result as EnbAccessRequest
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
			await queryClient.invalidateQueries({
				queryKey: api.registry.listEnbAccessRequests.key(),
			})
		},
	})
}

export function useEnbAccessPaymentStatusQuery(
	requestId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.enbAccess.getPaymentStatus.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId) && (options?.enabled ?? true),
		staleTime: 0,
		refetchOnWindowFocus: true,
		cancelRefetch: false,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			return unpaidTlpePaymentPollMs(query.state.data as CtcPaymentStatus | undefined)
		},
	})
}

export function useEnbAccessPaymentBrandsQuery(
	requestId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<MeetingPaymentBrands>({
		...api.enbAccess.listPaymentBrands.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId) && (options?.enabled ?? true),
		staleTime: 60 * 1000,
	})
}

export function useCreateEnbAccessPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input?: { paymentOptionCode?: string; savedCardId?: string }) =>
			(orpcClient as any).enbAccess.createPayment({
				requestId,
				...(input?.savedCardId ? { savedCardId: input.savedCardId } : {}),
				...(input?.paymentOptionCode && !input?.savedCardId
					? { paymentOptionCode: input.paymentOptionCode }
					: {}),
			}) as Promise<CreateCtcPaymentResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.enbAccess.getPaymentStatus.key({ input: { requestId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
		},
	})
}

export function useSimulateEnbAccessPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () =>
			(orpcClient as any).enbAccess.simulatePayment({ requestId }) as Promise<CtcPaymentStatus>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.enbAccess.getPaymentStatus.key({ input: { requestId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
		},
	})
}

export function useViewGrantedEnbEntryMutation() {
	return useMutation({
		mutationFn: async (requestId: string) => {
			const result = await (orpcClient as any).enbAccess.viewGrantedEntry({ requestId })
			return result as GrantedEnbScopedEntry
		},
	})
}

export function useViewGrantedEnbQuery(requestId: string | null, page: number, pageSize = 10) {
	return useQuery<ViewGrantedEnbResult>({
		...api.enbAccess.viewGrantedEnb.queryOptions({
			input: {
				requestId: requestId ?? "",
				limit: pageSize,
				offset: (page - 1) * pageSize,
			},
			enabled: Boolean(requestId),
			staleTime: 30 * 1000,
		}),
	})
}
