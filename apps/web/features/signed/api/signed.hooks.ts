import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CtcPaymentStatus,
	MeetingPaymentBrands,
	RequestCertifiedTrueCopy,
	SignedDocument,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useSignedDocumentsQuery(enabled: boolean) {
	return useQuery({
		...api.signed.listDocuments.queryOptions({
			staleTime: 30 * 1000,
			refetchOnWindowFocus: true,
		}),
		enabled,
		refetchInterval: query => {
			const rows = query.state.data as SignedDocument[] | undefined
			if (
				!rows?.some(
					row =>
						row.ctcRequest?.requesterPaymentMethod === "online" &&
						row.ctcRequest.outcome === "pending" &&
						!row.ctcRequest.paymentPaid
				)
			) {
				return false
			}
			return 2_000
		},
	})
}

function unpaidCtcPaymentPollMs(data: CtcPaymentStatus | undefined): number | false {
	if (!data || data.paid) return false
	const hasActiveCheckout = Boolean(data.checkoutUrl?.trim() || data.qrCode?.trim())
	return hasActiveCheckout ? 1_500 : 2_000
}

export function useRequestCertifiedTrueCopyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: RequestCertifiedTrueCopy) =>
			(orpcClient as any).signed.requestCertifiedTrueCopy(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.listEnbAccessRequests.key() })
		},
	})
}

export function useCtcPaymentStatusQuery(requestId: string | undefined) {
	return useQuery({
		...api.signed.getCtcPaymentStatus.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: query => unpaidCtcPaymentPollMs(query.state.data as CtcPaymentStatus | undefined),
	})
}

export function useCtcPaymentBrandsQuery(requestId: string | undefined) {
	return useQuery<MeetingPaymentBrands>({
		...api.signed.listCtcPaymentBrands.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId),
		staleTime: 60 * 1000,
	})
}

export function useCreateCtcPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input?: { paymentOptionCode?: string }) =>
			(orpcClient as any).signed.createCtcPayment({
				requestId,
				paymentOptionCode: input?.paymentOptionCode,
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.signed.getCtcPaymentStatus.key({ input: { requestId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		},
	})
}

export function useSimulateCtcPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => (orpcClient as any).signed.simulateCtcPayment({ requestId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.signed.getCtcPaymentStatus.key({ input: { requestId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		},
	})
}
