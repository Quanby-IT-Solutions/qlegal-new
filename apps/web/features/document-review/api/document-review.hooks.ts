import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
	shouldSplitRenIntoChildMeetings,
	type AcceptDocumentReviewQuote,
	type ApproveDocumentReviewRequest,
	type CreateDocumentReviewRequest,
	type CreateUploadLimitPaymentResult,
	type DeclineDocumentReviewQuote,
	type DocumentReviewClientKycId,
	type DocumentReviewRequest,
	type MeetingPaymentBrands,
	type RejectDocumentReviewRequest,
	type SelectDocumentReviewOffer,
	type SendDocumentReviewQuote,
	type UploadLimitPaymentStatus,
} from "@repo/contracts"

import { unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import {
	readStoredTlpeCheckoutTransactionId,
	readTlpeTransactionIdFromReturnUrl,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function reviewNeedsLiveRefresh(request: DocumentReviewRequest | undefined): boolean {
	if (!request) return false
	if (request.status === "open" && request.offersOpenUntil) {
		// Keep polling while marketplace is open so expired empty windows can be re-extended.
		return true
	}
	if (request.status === "quote_sent") return true
	if (request.status !== "approved" || request.approvedPath !== "meeting") return false
	const slots = request.sessionSignerSlots ?? []
	if (!shouldSplitRenIntoChildMeetings(slots)) return false
	return (request.childAppointmentIds?.length ?? 0) === 0
}

export function useDocumentReviewRequestsQuery() {
	return useQuery<DocumentReviewRequest[]>({
		...api.documentReviewRequest.list.queryOptions({
			staleTime: 5 * 1000,
			refetchIntervalInBackground: false,
			refetchOnWindowFocus: true,
		}),
		refetchInterval: query => {
			if (query.state.error) return false
			const rows = query.state.data ?? []
			const marketplaceLive = rows.some(reviewNeedsLiveRefresh)
			return marketplaceLive ? 3_000 : 20_000
		},
	})
}

export function useDocumentReviewRequestQuery(id: string | undefined) {
	return useQuery<DocumentReviewRequest>({
		...api.documentReviewRequest.get.queryOptions({
			input: { id: id ?? "__none__" },
		}),
		enabled: Boolean(id),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: query => {
			if (query.state.error) return false
			return reviewNeedsLiveRefresh(query.state.data) ? 3_000 : false
		},
		refetchIntervalInBackground: false,
	})
}

export function useCreateDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateDocumentReviewRequest) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.create(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			// Do not await — mutateAsync waits on onSuccess, and list refetch can finish
			// (showing the new upload) while the dialog stays stuck on Submitting.
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useApproveDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: ApproveDocumentReviewRequest) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.approve(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useAdvanceDocumentReviewQuicksignMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (reviewRequestId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.advanceQuicksign({ id: reviewRequestId }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function usePrepareReviewQuicksignSigningMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			reviewRequestId: string
			scope: "current" | "all"
			projectId?: string
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.prepareQuicksignSigning({
				id: input.reviewRequestId,
				scope: input.scope,
				projectId: input.projectId,
			}) as Promise<{
				bootstrappedCount: number
				initiatedCount: number
				totalDocuments: number
				allReady: boolean
			}>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useRejectDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RejectDocumentReviewRequest) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.reject(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useCancelDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.cancel({ id }) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useSendDocumentReviewQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SendDocumentReviewQuote) =>
			(orpcClient as any).documentReviewRequest.sendQuote(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useAcceptDocumentReviewQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AcceptDocumentReviewQuote) =>
			(orpcClient as any).documentReviewRequest.acceptQuote(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useSelectDocumentReviewOfferMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SelectDocumentReviewOffer) =>
			(orpcClient as any).documentReviewRequest.selectOffer(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useEnsureDocumentReviewQuoteAppointmentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string; selectedSlot?: string }) =>
			(orpcClient as any).documentReviewRequest.ensureQuoteAppointment(input) as Promise<{
				appointmentId: string
				reviewRequest: DocumentReviewRequest
			}>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useDeclineDocumentReviewQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DeclineDocumentReviewQuote) =>
			(orpcClient as any).documentReviewRequest.declineQuote(
				input
			) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useClaimDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(orpcClient as any).documentReviewRequest.claim({ id }) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useDocumentReviewClientKycIdQuery(
	reviewRequestId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<DocumentReviewClientKycId>({
		...api.documentReviewRequest.getClientKycId.queryOptions({
			input: { id: reviewRequestId ?? "__none__" },
		}),
		enabled: Boolean(reviewRequestId) && (options?.enabled ?? true),
		staleTime: 60_000,
	})
}

function uploadLimitPaymentStatusInput(opts?: {
	paymentOptionCode?: string
	tlpeTransactionId?: string
	syncFromRemote?: boolean
}) {
	return {
		...(opts?.paymentOptionCode ? { paymentOptionCode: opts.paymentOptionCode } : {}),
		...(opts?.tlpeTransactionId ? { tlpeTransactionId: opts.tlpeTransactionId } : {}),
		...(opts?.syncFromRemote ? { syncFromRemote: true as const } : {}),
	}
}

function isUploadLimitAltPayNetReturn(search = ""): boolean {
	const params = new URLSearchParams(search)
	return (
		params.get("payment") === "return" ||
		params.get("uploadLimit") === "1" ||
		Boolean(params.get("transaction_id")?.trim() || params.get("transactionId")?.trim())
	)
}

export function useUploadLimitPaymentStatusQuery(options?: {
	enabled?: boolean
	paymentOptionCode?: string
	/** Poll while unpaid so webhook/success updates the UI without a manual refresh. */
	pollWhileUnpaid?: boolean
}) {
	const paymentOptionCodeRef = React.useRef(options?.paymentOptionCode)
	paymentOptionCodeRef.current = options?.paymentOptionCode
	const queryClient = useQueryClient()

	const statusQueryKey = api.documentReviewRequest.getUploadLimitPaymentStatus.key({
		input: uploadLimitPaymentStatusInput({
			paymentOptionCode: options?.paymentOptionCode,
		}),
	})

	const fetchStatus = React.useCallback(
		async (opts?: { syncFromRemote?: boolean }) => {
			const search = typeof window !== "undefined" ? window.location.search : ""
			const returningFromAltPayNet = isUploadLimitAltPayNetReturn(search)
			const paymentIntentId =
				typeof window !== "undefined"
					? new URLSearchParams(search).get("paymentIntentId")?.trim() || undefined
					: undefined
			const tlpeTransactionId =
				readTlpeTransactionIdFromReturnUrl(search) ||
				(paymentIntentId ? readStoredTlpeCheckoutTransactionId(paymentIntentId) : undefined)
			const prev = queryClient.getQueryData<UploadLimitPaymentStatus>(statusQueryKey)
			const unpaidCheckoutOpen = Boolean(
				prev && !prev.paid && (prev.checkoutUrl?.trim() || prev.qrCode?.trim())
			)
			const input = uploadLimitPaymentStatusInput({
				paymentOptionCode: paymentOptionCodeRef.current,
				...(tlpeTransactionId ? { tlpeTransactionId } : {}),
				...(opts?.syncFromRemote || returningFromAltPayNet || unpaidCheckoutOpen
					? { syncFromRemote: true }
					: {}),
			})
			return queryClient.fetchQuery({
				queryKey: statusQueryKey,
				queryFn: async () =>
					(orpcClient as any).documentReviewRequest.getUploadLimitPaymentStatus(
						input
					) as Promise<UploadLimitPaymentStatus>,
				staleTime: 0,
			})
		},
		[queryClient, statusQueryKey]
	)

	const query = useQuery<UploadLimitPaymentStatus>({
		...api.documentReviewRequest.getUploadLimitPaymentStatus.queryOptions({
			input: uploadLimitPaymentStatusInput({
				paymentOptionCode: options?.paymentOptionCode,
			}),
		}),
		queryKey: statusQueryKey,
		queryFn: async () => fetchStatus(),
		enabled: options?.enabled !== false,
		staleTime: 0,
		refetchOnWindowFocus: true,
		cancelRefetch: false,
		refetchInterval: query => {
			if (!options?.pollWhileUnpaid) return false
			if (query.state.fetchStatus === "fetching") return false
			return unpaidTlpePaymentPollMs(query.state.data as UploadLimitPaymentStatus | undefined)
		},
	})

	return { ...query, syncFromRemote: () => fetchStatus({ syncFromRemote: true }) }
}

/** Invalidate/refetch upload-limit status after TLPE webhook or return sync. */
export function useUploadLimitPaymentRealtimeSync(enabled = true) {
	const queryClient = useQueryClient()
	React.useEffect(() => {
		if (!enabled) return
		return subscribeQlegalEvent("document-review:upload-limit-payment-updated", () => {
			void queryClient.invalidateQueries({
				predicate: q =>
					JSON.stringify(q.queryKey).includes("getUploadLimitPaymentStatus"),
			})
		})
	}, [enabled, queryClient])
}

export function useUploadLimitPaymentBrandsQuery(options?: { enabled?: boolean }) {
	return useQuery<MeetingPaymentBrands>({
		...api.documentReviewRequest.listUploadLimitPaymentBrands.queryOptions({}),
		enabled: options?.enabled !== false,
		staleTime: 60_000,
	})
}

export function useCreateUploadLimitPaymentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			targetLimitMb: 25 | 50
			paymentOptionCode?: string
		}) =>
			(orpcClient as any).documentReviewRequest.createUploadLimitPayment(input) as Promise<
				CreateUploadLimitPaymentResult
			>,
		onSuccess: async result => {
			if (result.paymentIntentId) {
				storeTlpeCheckoutTransactionId(result.paymentIntentId, result.checkoutUrl)
			}
			await queryClient.invalidateQueries({
				predicate: q =>
					JSON.stringify(q.queryKey).includes("getUploadLimitPaymentStatus"),
			})
		},
	})
}

export type { DocumentReviewRequest }
