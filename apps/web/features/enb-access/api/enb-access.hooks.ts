import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CtcPaymentStatus,
	MeetingPaymentBrands,
	CreateCtcPaymentResult,
	EnbAccessRequest,
	EnbEntryLookupResult,
	LookupEnbEntryForAccess,
	SubmitVirtualEnbAccessRequest,
	GrantedEnbScopedEntry,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useEnbAccessMyRequestsQuery(enabled = true) {
	return useQuery<EnbAccessRequest[]>({
		...api.enbAccess.listMyRequests.queryOptions({
			staleTime: 30 * 1000,
			refetchOnWindowFocus: true,
		}),
		enabled,
		refetchInterval: query => {
			const rows = query.state.data as EnbAccessRequest[] | undefined
			if (
				!rows?.some(
					row =>
						row.requesterPaymentMethod === "online" &&
						row.outcome === "pending" &&
						row.ctcPaymentStatus !== "succeeded"
				)
			) {
				return false
			}
			return 5_000
		},
	})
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

export function useEnbAccessPaymentStatusQuery(requestId: string | undefined) {
	return useQuery({
		...api.enbAccess.getPaymentStatus.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId),
		staleTime: 5 * 1000,
		refetchInterval: query => {
			const data = query.state.data as CtcPaymentStatus | undefined
			if (!data || data.paid) return false
			return 5_000
		},
	})
}

export function useEnbAccessPaymentBrandsQuery(requestId: string | undefined) {
	return useQuery<MeetingPaymentBrands>({
		...api.enbAccess.listPaymentBrands.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId),
		staleTime: 60 * 1000,
	})
}

export function useCreateEnbAccessPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input?: { paymentOptionCode?: string }) =>
			(orpcClient as any).enbAccess.createPayment({
				requestId,
				paymentOptionCode: input?.paymentOptionCode,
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
		mutationFn: () => (orpcClient as any).enbAccess.simulatePayment({ requestId }) as Promise<CtcPaymentStatus>,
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
