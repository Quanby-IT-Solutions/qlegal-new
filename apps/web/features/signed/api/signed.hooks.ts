import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateCtcPaymentResult,
	CtcPaymentStatus,
	MeetingPaymentBrands,
	RequestCertifiedTrueCopy,
	RequestVoidDocument,
	SignedDocument,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { TLPE_UNPAID_LIST_POLL_MS, unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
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
						row.ctcRequest?.outcome === "pending" &&
						Boolean(row.ctcRequest.quoteSentAt) &&
						!row.ctcRequest.paymentPaid
				)
			) {
				return false
			}
			return TLPE_UNPAID_LIST_POLL_MS
		},
	})
}

/** After AltPayNet redirects back to /signed?payment=return&requestId=… */
export function useSignedCtcPaymentReturnFromAltPayNet(onSynced?: (requestId: string) => void) {
	const queryClient = useQueryClient()
	const onSyncedRef = React.useRef(onSynced)

	React.useEffect(() => {
		onSyncedRef.current = onSynced
	}, [onSynced])

	const refetchList = React.useCallback(async () => {
		await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		const requestId = new URLSearchParams(window.location.search).get("requestId")?.trim()
		if (requestId) onSyncedRef.current?.(requestId)
	}, [queryClient])

	useTlpePaymentReturnRefetch(refetchList, "/signed")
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

export function useRequestVoidDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: RequestVoidDocument) => (orpcClient as any).signed.requestVoid(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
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
		cancelRefetch: false,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			return unpaidTlpePaymentPollMs(query.state.data as CtcPaymentStatus | undefined)
		},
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
	return useMutation<CreateCtcPaymentResult, Error, { paymentOptionCode?: string } | undefined>({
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

export function usePayCtcFromWalletMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => (orpcClient as any).signed.payCtcFromWallet({ requestId }),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.signed.getCtcPaymentStatus.key({ input: { requestId } }),
				}),
				queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() }),
				queryClient.invalidateQueries({ queryKey: api.registry.listEnbAccessRequests.key() }),
				queryClient.invalidateQueries({ queryKey: ["wallet"] }),
			])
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
