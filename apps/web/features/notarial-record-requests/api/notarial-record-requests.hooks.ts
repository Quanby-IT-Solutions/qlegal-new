import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	NotarialRecordDocumentKind,
	NotarialRecordDocumentPdf,
	NotarialRecordPrefill,
	NotarialRecordRef,
	NotarialRecordRequestDetail,
	NotarialRecordRequestSummary,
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
