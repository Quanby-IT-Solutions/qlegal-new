import { useEffect } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
	shouldSplitRenIntoChildMeetings,
	type AcceptDocumentReviewQuote,
	type ApproveCtcReview,
	type ApproveDocumentReviewRequest,
	type CancelDocumentReviewRequest,
	type CreateDocumentReviewRequest,
	type CreateEnpInitiatedDocumentReview,
	type DeclineDocumentReviewQuote,
	type DenyCtcReview,
	type DocumentReviewClientKycId,
	type DocumentReviewRequest,
	type EnpClient,
	type RejectDocumentReviewRequest,
	type RemoveDocumentReviewFile,
	type ReplaceDocumentReviewFile,
	type SaveHybridParticipants,
	type SelectDocumentReviewOffer,
	type SendCtcReviewQuote,
	type SendDocumentReviewQuote,
	type UploadDocumentReviewFileVersion,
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

/** open/pending wait for a claim or quote; quote_sent and pending REN-split stay on the faster poll. */
function reviewIsWaitingForLiveUpdate(request: DocumentReviewRequest | undefined): boolean {
	if (!request) return false
	if (request.status === "open" || request.status === "pending") return true
	return reviewNeedsLiveRefresh(request)
}

function reviewRequestRefetchInterval(
	request: DocumentReviewRequest | undefined,
	error: unknown
): number | false {
	const isWaiting = reviewIsWaitingForLiveUpdate(request)
	// On error, last successful data (if any) still tells us the status. If the
	// first fetch failed and there is no data, status is unknown — keep a 30s
	// backoff so a transient 500 can recover without a reload or visibility event.
	if (error) {
		return isWaiting || !request ? 30_000 : false
	}
	if (!isWaiting) return false
	return reviewNeedsLiveRefresh(request) ? 3_000 : 12_000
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
	const query = useQuery<DocumentReviewRequest>({
		...api.documentReviewRequest.get.queryOptions({
			input: { id: id ?? "__none__" },
		}),
		enabled: Boolean(id),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: queryState =>
			reviewRequestRefetchInterval(queryState.state.data, queryState.state.error),
		refetchIntervalInBackground: false,
	})

	const refetch = query.refetch
	const waiting = Boolean(id) && reviewIsWaitingForLiveUpdate(query.data)

	useEffect(() => {
		if (!waiting) return

		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") void refetch()
		}
		const onPageShow = () => {
			void refetch()
		}

		document.addEventListener("visibilitychange", onVisibilityChange)
		window.addEventListener("pageshow", onPageShow)
		return () => {
			document.removeEventListener("visibilitychange", onVisibilityChange)
			window.removeEventListener("pageshow", onPageShow)
		}
	}, [waiting, refetch])

	return query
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

/** RON-125: the originating ENP approves a Certified True Copy request (Approval letter). */
export function useApproveCtcReviewMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: ApproveCtcReview) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.approveCtc(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

/** RON-125: the originating ENP denies a Certified True Copy request (Denial letter, no fee). */
export function useDenyCtcReviewMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DenyCtcReview) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.denyCtc(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

/** RON-127: fetch the principal's e-signed Copy Request letter and open it in a new tab. */
export async function openCtcRequestLetterPdf(input: { id: string; fileObjectId: string }) {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
	const res = (await (orpcClient as any).documentReviewRequest.getCtcRequestLetterPdf(input)) as {
		filename: string
		base64: string
	}
	const bytes = Uint8Array.from(atob(res.base64), c => c.charCodeAt(0))
	const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	window.open(url, "_blank", "noopener")
	setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** RON-126: the originating ENP sends the fee quote for an approved Certified True Copy. */
export function useSendCtcQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SendCtcReviewQuote) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.sendCtcQuote(
				input
			) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

/**
 * RON-209: the originating ENP hands a paid Certified True Copy to QuickSign when the automatic
 * handoff stalled. Rejects with the server's reason so the ENP sees why it cannot start.
 */
export function useStartCtcCertificationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.startCtcCertification(
				input
			) as Promise<DocumentReviewRequest>,
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

/** RON-125: open the issued Approval or Denial letter in a new tab. */
export async function openCtcLetterPdf(input: { id: string }) {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
	const res = (await (orpcClient as any).documentReviewRequest.getCtcLetterPdf(input)) as {
		filename: string
		base64: string
	}
	const bytes = Uint8Array.from(atob(res.base64), c => c.charCodeAt(0))
	const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	window.open(url, "_blank", "noopener")
	setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function useCancelDocumentReviewRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CancelDocumentReviewRequest) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.cancel(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useRemoveDocumentReviewFileMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RemoveDocumentReviewFile) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.removeFile(input) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useReplaceDocumentReviewFileMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: ReplaceDocumentReviewFile) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.replaceFile(
				input
			) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useUploadDocumentReviewFileVersionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UploadDocumentReviewFileVersion) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).documentReviewRequest.uploadFileVersion(
				input
			) as Promise<DocumentReviewRequest>,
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

export function useEnpClientsQuery(q: string, enabled: boolean) {
	return useQuery<EnpClient[]>({
		...api.documentReviewRequest.listEnpClients.queryOptions({
			input: { q: q.trim() || undefined, limit: 50 },
		}),
		enabled,
		/** Fresh while the upload modal is open — new sign-ups appear without a page reload. */
		staleTime: 0,
		refetchInterval: enabled ? 8_000 : false,
	})
}

export function useCreateEnpDocumentReviewWithQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateEnpInitiatedDocumentReview) =>
			(orpcClient as any).documentReviewRequest.createByEnpWithQuote(
				input
			) as Promise<DocumentReviewRequest>,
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

/** Hybrid: save the participant list (ENP or client); the client may confirm in the same save. */
export function useSaveHybridParticipantsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SaveHybridParticipants) =>
			(orpcClient as any).documentReviewRequest.saveHybridParticipants(
				input
			) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useSelectDocumentReviewOfferMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SelectDocumentReviewOffer) =>
			(orpcClient as any).documentReviewRequest.selectOffer(
				input
			) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useEnsureDocumentReviewQuoteAppointmentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			selectedSlot?: string
			/** Hybrid: client confirms the signing setup while preparing payment. */
			confirmHybridSetup?: boolean
		}) =>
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
		mutationFn: async (input: string | { id: string; claimToken?: string }) =>
			(orpcClient as any).documentReviewRequest.claim(
				typeof input === "string" ? { id: input } : input
			) as Promise<DocumentReviewRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
		},
	})
}

export function useDocumentReviewClientKycIdQuery(
	reviewRequestId: string | undefined,
	fileObjectId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<DocumentReviewClientKycId>({
		...api.documentReviewRequest.getClientKycId.queryOptions({
			input: {
				id: reviewRequestId ?? "__none__",
				fileObjectId: fileObjectId ?? "__none__",
			},
		}),
		enabled:
			Boolean(reviewRequestId) && Boolean(fileObjectId) && (options?.enabled ?? true),
		staleTime: 60_000,
	})
}

export type { DocumentReviewRequest }
