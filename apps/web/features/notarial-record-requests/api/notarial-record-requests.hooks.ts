import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	InspectionMeetingJoin,
	NotarialRecordDocumentKind,
	NotarialRecordDocumentPdf,
	NotarialRecordPrefill,
	NotarialRecordRef,
	NotarialRecordRequestDetail,
	NotarialRecordRequestEnpSummary,
	NotarialRecordRequestSecretarySummary,
	NotarialRecordRequestSummary,
	NotarialReleaseCopy,
	ReproductionReleaseCopyItem,
	SubmitInspectionRequest,
	SubmitNotarialRecordRequestResult,
	SubmitReproductionRequest,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const client = orpcClient as any

/** RON-144: record details for an Inspection / Reproduction request. */
export function useNotarialRecordPrefillQuery(ref: NotarialRecordRef | null) {
	return useQuery<NotarialRecordPrefill>({
		...api.notarialRecordRequests.getPrefill.queryOptions({
			input: ref ?? { appointmentId: "__skip__", documentFileId: "__skip__" },
		}),
		enabled: Boolean(ref),
		staleTime: 0,
		retry: false,
	})
}

/** RON-144: the principal's own requests (status on Notarized). */
export function useMyNotarialRecordRequestsQuery(enabled: boolean) {
	return useQuery<NotarialRecordRequestSummary[]>({
		...api.notarialRecordRequests.listMine.queryOptions({
			staleTime: 30 * 1000,
			refetchOnWindowFocus: true,
		}),
		enabled,
	})
}

export function useNotarialRecordRequestQuery(id: string | null) {
	return useQuery<NotarialRecordRequestDetail>({
		...api.notarialRecordRequests.get.queryOptions({ input: { id: id ?? "__skip__" } }),
		enabled: Boolean(id),
		staleTime: 0,
		retry: false,
	})
}

/** RON-144: submit the e-signed Template A letter to the ENP who notarized the record. */
export function useSubmitInspectionRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation<SubmitNotarialRecordRequestResult, Error, SubmitInspectionRequest>({
		mutationFn: (input: SubmitInspectionRequest) =>
			client.notarialRecordRequests.submitInspection(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.notarialRecordRequests.listMine.key() })
		},
	})
}

/** RON-145: submit the e-signed Template B letter to the ENP who notarized the record. */
export function useSubmitReproductionRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation<SubmitNotarialRecordRequestResult, Error, SubmitReproductionRequest>({
		mutationFn: (input: SubmitReproductionRequest) =>
			client.notarialRecordRequests.submitReproduction(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.notarialRecordRequests.listMine.key() })
		},
	})
}

/** RON-148: fetch a request letter or notice PDF and open the browser download. */
export async function downloadNotarialRecordDocument(
	id: string,
	document: NotarialRecordDocumentKind
): Promise<void> {
	const pdf = (await client.notarialRecordRequests.getDocumentPdf({
		id,
		document,
	})) as NotarialRecordDocumentPdf
	const bytes = Uint8Array.from(atob(pdf.base64), c => c.charCodeAt(0))
	const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	const a = window.document.createElement("a")
	a.href = url
	a.download = pdf.filename
	a.click()
	setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** RON-147: a released reproduction item (principal's own copy only). */
export async function downloadNotarialReleaseCopy(
	id: string,
	item: ReproductionReleaseCopyItem
): Promise<void> {
	const pdf = (await client.notarialRecordRequests.getReleaseCopy({
		id,
		item,
	})) as NotarialReleaseCopy
	const bytes = Uint8Array.from(atob(pdf.base64), c => c.charCodeAt(0))
	const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	const a = window.document.createElement("a")
	a.href = url
	a.download = pdf.filename
	a.click()
	setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** RON-146: requests routed to the ENP (or read-only for that ENP's secretary). */
export function useEnpNotarialRecordRequestsQuery(enabled: boolean, enpUserId?: string) {
	return useQuery<NotarialRecordRequestEnpSummary[]>({
		...api.notarialRecordRequests.listForEnp.queryOptions({
			input: enpUserId ? { enpUserId } : {},
		}),
		enabled,
		staleTime: 30 * 1000,
		refetchOnWindowFocus: true,
	})
}

/** RON-160: requests for every ENP the secretary covers (secretary console). */
export function useSecretaryNotarialRecordRequestsQuery(enabled = true) {
	return useQuery<NotarialRecordRequestSecretarySummary[]>({
		...api.notarialRecordRequests.listForSecretary.queryOptions(),
		enabled,
		staleTime: 30 * 1000,
		refetchOnWindowFocus: true,
	})
}

/** RON-157: a join token for the built-in virtual inspection room (principal or ENP). */
export function useJoinInspectionMeetingQuery(id: string) {
	return useQuery<InspectionMeetingJoin>({
		queryKey: ["notarialRecordRequests", "joinInspectionMeeting", id],
		queryFn: () => client.notarialRecordRequests.joinInspectionMeeting({ id }),
		staleTime: Infinity,
		gcTime: 0,
		retry: false,
		refetchOnWindowFocus: false,
	})
}

export type NotarialReviewActionName =
	| "saveEnpUseOnly"
	| "requestRequirements"
	| "submitAdditionalInfo"
	| "approveInspection"
	| "declineInspection"
	| "acceptReproduction"
	| "returnReproduction"
	| "sendFeeQuote"
	| "submitPayment"
	| "confirmPayment"
	| "startVerification"
	| "approveReproduction"
	| "unableToVerify"
	| "confirmAttendance"
	| "rescheduleInspection"
	| "markNoShow"
	| "signInspectionEntry"
	| "recordInspectionOutcome"
	| "releaseReproduction"
	| "scheduleInspectionRelease"

/** RON-146: one review action on a request; refreshes the request and the lists. */
export function useNotarialReviewActionMutation(action: NotarialReviewActionName) {
	const queryClient = useQueryClient()
	return useMutation<NotarialRecordRequestDetail, Error, { id: string } & Record<string, unknown>>({
		// Every action takes { id, ...fields } and returns the detail; the server validates the fields.
		mutationFn: input => client.notarialRecordRequests[action](input),
		onSuccess: async detail => {
			queryClient.setQueryData(
				api.notarialRecordRequests.get.queryKey({ input: { id: detail.id } }),
				detail
			)
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.notarialRecordRequests.listMine.key() }),
				queryClient.invalidateQueries({ queryKey: api.notarialRecordRequests.listForEnp.key() }),
			])
		},
	})
}
