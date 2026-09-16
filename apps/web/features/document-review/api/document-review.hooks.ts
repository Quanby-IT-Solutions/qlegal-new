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
	type SendDocumentReviewQuote,
	type UploadLimitPaymentStatus,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function reviewNeedsLiveRefresh(request: DocumentReviewRequest | undefined): boolean {
	if (!request) return false
	if (request.status === "quote_sent") return true
	if (request.status !== "approved" || request.approvedPath !== "meeting") return false
	const slots = request.sessionSignerSlots ?? []
	if (!shouldSplitRenIntoChildMeetings(slots)) return false
	return (request.childAppointmentIds?.length ?? 0) === 0
}

export function useDocumentReviewRequestsQuery() {
	return useQuery<DocumentReviewRequest[]>({
		...api.documentReviewRequest.list.queryOptions({
			staleTime: 10 * 1000,
			refetchIntervalInBackground: false,
			refetchOnWindowFocus: true,
		}),
		refetchInterval: query => (query.state.error ? false : 20_000),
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
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useApproveDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: ApproveDocumentReviewRequest) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.approve(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useAdvanceDocumentReviewQuicksignMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (reviewRequestId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.advanceQuicksign({ id: reviewRequestId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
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
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useRejectDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RejectDocumentReviewRequest) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.reject(input) as Promise<DocumentReviewRequest>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useCancelDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.cancel({ id }) as Promise<DocumentReviewRequest>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useSendDocumentReviewQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SendDocumentReviewQuote) =>
			(orpcClient as any).documentReviewRequest.sendQuote(input) as Promise<DocumentReviewRequest>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useAcceptDocumentReviewQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AcceptDocumentReviewQuote) =>
			(orpcClient as any).documentReviewRequest.acceptQuote(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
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
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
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
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useClaimDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(orpcClient as any).documentReviewRequest.claim({ id }) as Promise<DocumentReviewRequest>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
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

export function useUploadLimitPaymentStatusQuery(options?: {
	enabled?: boolean
	paymentOptionCode?: string
}) {
	return useQuery<UploadLimitPaymentStatus>({
		...api.documentReviewRequest.getUploadLimitPaymentStatus.queryOptions({
			input: {
				...(options?.paymentOptionCode
					? { paymentOptionCode: options.paymentOptionCode }
					: {}),
			},
		}),
		enabled: options?.enabled !== false,
		staleTime: 0,
		refetchOnWindowFocus: true,
	})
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
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				predicate: q =>
					JSON.stringify(q.queryKey).includes("getUploadLimitPaymentStatus"),
			})
		},
	})
}

export type { DocumentReviewRequest }
