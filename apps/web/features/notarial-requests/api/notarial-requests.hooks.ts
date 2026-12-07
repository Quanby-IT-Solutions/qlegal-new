import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminApproveNotarialRequestInput,
	AdminDeclineNotarialRequestInput,
	NotarialRequestDetail,
	NotarialRequestDocumentKind,
	NotarialRequestDocumentPdf,
	NotarialRequestEnpDecisionInput,
	NotarialRequestEnpFeeInput,
	NotarialRequestEnpOption,
	NotarialRequestEntryMatchInput,
	NotarialRequestEntryMatchResult,
	NotarialRequestStatus,
	NotarialRequestSummary,
	SubmitCtcNotarialRequest,
	SubmitNotarialRequestPaymentInput,
	SubmitNotarialRequestResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const client = orpcClient as any

/** Lists poll so a new request or decision shows up without a reload (no live socket event). */
const LIST_REFETCH_MS = 60 * 1000

export function useNotarialRequestEnpsQuery(enabled: boolean) {
	return useQuery<NotarialRequestEnpOption[]>({
		...api.notarialRequests.listEnps.queryOptions({ input: {} }),
		enabled,
		staleTime: 5 * 60 * 1000,
	})
}

/** Matched or not only; the server rate-limits this per user. */
export function checkNotarialRequestEntry(
	input: NotarialRequestEntryMatchInput
): Promise<NotarialRequestEntryMatchResult> {
	return client.notarialRequests.matchEntry(input)
}

export function useMyNotarialRequestsQuery(enabled: boolean) {
	return useQuery<NotarialRequestSummary[]>({
		...api.notarialRequests.listMine.queryOptions({}),
		enabled,
		refetchInterval: LIST_REFETCH_MS,
		refetchOnWindowFocus: true,
	})
}

export function useEnpNotarialRequestsQuery(enabled: boolean) {
	return useQuery<NotarialRequestSummary[]>({
		...api.notarialRequests.listForEnp.queryOptions({}),
		enabled,
		refetchInterval: LIST_REFETCH_MS,
		refetchOnWindowFocus: true,
	})
}

export function useAdminNotarialRequestsQuery(status: NotarialRequestStatus | null) {
	return useQuery<NotarialRequestSummary[]>({
		...api.notarialRequests.adminList.queryOptions({
			input: status ? { status } : {},
		}),
		refetchInterval: LIST_REFETCH_MS,
		refetchOnWindowFocus: true,
	})
}

export function useNotarialRequestQuery(id: string | null) {
	return useQuery<NotarialRequestDetail>({
		...api.notarialRequests.get.queryOptions({ input: { id: id ?? "__skip__" } }),
		enabled: Boolean(id),
		staleTime: 0,
		retry: false,
		refetchOnWindowFocus: true,
	})
}

function useInvalidateNotarialRequests() {
	const queryClient = useQueryClient()
	return async () => {
		await queryClient.invalidateQueries({ queryKey: api.notarialRequests.key() })
	}
}

export function useSubmitCtcNotarialRequestMutation() {
	const invalidate = useInvalidateNotarialRequests()
	return useMutation<SubmitNotarialRequestResult, Error, SubmitCtcNotarialRequest>({
		mutationFn: input => client.notarialRequests.submitCtc(input),
		onSuccess: invalidate,
	})
}

function useDetailMutation<I>(call: (input: I) => Promise<NotarialRequestDetail>) {
	const queryClient = useQueryClient()
	const invalidate = useInvalidateNotarialRequests()
	return useMutation<NotarialRequestDetail, Error, I>({
		mutationFn: call,
		onSuccess: async detail => {
			queryClient.setQueryData(
				api.notarialRequests.get.queryKey({ input: { id: detail.id } }),
				detail
			)
			await invalidate()
		},
	})
}

export const useCancelNotarialRequestMutation = () =>
	useDetailMutation((input: { id: string }) => client.notarialRequests.cancel(input))

export const useEnpDecideNotarialRequestMutation = () =>
	useDetailMutation((input: NotarialRequestEnpDecisionInput) =>
		client.notarialRequests.enpDecide(input)
	)

export const useEnpUpdateNotarialRequestFeeMutation = () =>
	useDetailMutation((input: NotarialRequestEnpFeeInput) =>
		client.notarialRequests.enpUpdateFee(input)
	)

export const useSubmitNotarialRequestPaymentMutation = () =>
	useDetailMutation((input: SubmitNotarialRequestPaymentInput) =>
		client.notarialRequests.submitPayment(input)
	)

export const useAdminConfirmNotarialRequestPaymentMutation = () =>
	useDetailMutation((input: { id: string }) => client.notarialRequests.adminConfirmPayment(input))

export const useAdminRejectNotarialRequestPaymentMutation = () =>
	useDetailMutation((input: { id: string; note: string }) =>
		client.notarialRequests.adminRejectPayment(input)
	)

export const useAdminApproveNotarialRequestMutation = () =>
	useDetailMutation((input: AdminApproveNotarialRequestInput) =>
		client.notarialRequests.adminApprove(input)
	)

export const useAdminDeclineNotarialRequestMutation = () =>
	useDetailMutation((input: AdminDeclineNotarialRequestInput) =>
		client.notarialRequests.adminDecline(input)
	)

/** Download one of the request's letters (same PDF as the email attachment). */
export async function downloadNotarialRequestDocument(
	id: string,
	document: NotarialRequestDocumentKind
): Promise<void> {
	const pdf = (await client.notarialRequests.getDocumentPdf({
		id,
		document,
	})) as NotarialRequestDocumentPdf
	const bytes = Uint8Array.from(atob(pdf.base64), c => c.charCodeAt(0))
	const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	const a = window.document.createElement("a")
	a.href = url
	a.download = pdf.filename
	a.click()
	setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
