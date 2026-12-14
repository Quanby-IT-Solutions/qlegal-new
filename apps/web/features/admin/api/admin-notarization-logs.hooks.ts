import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type {
	NotarizationLogRow,
	NotarizationLogsResult,
	NotarizationUploadsResult,
	NotarizationUploadStage,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export type NotarizationLogsListInput = {
	from?: string
	to?: string
	q?: string
	enpUserId?: string
	actType?: NotarizationLogRow["actType"]
	completionStatus?: NotarizationLogRow["completionStatus"]
	scStatus?: NotarizationLogRow["scStatus"]
	limit?: number
	offset?: number
}

export function notarizationLogsListOptions(input: NotarizationLogsListInput) {
	return api.notarizationLogs.list.queryOptions({
		input,
		staleTime: 30 * 1000,
	})
}

export function useNotarizationLogsQuery(input: NotarizationLogsListInput) {
	return useQuery<NotarizationLogsResult>({
		...notarizationLogsListOptions(input),
	})
}

/** Every notarization-logs query (entries and upload progress), for a combined refresh. */
export function notarizationLogsQueryKey() {
	return api.notarizationLogs.key()
}

export type NotarizationUploadsInput = {
	from?: string
	to?: string
	q?: string
	enpUserId?: string
	stage?: NotarizationUploadStage
	limit?: number
	offset?: number
}

/** Upload progress refreshes on its own while the tab is visible. */
export const NOTARIZATION_UPLOADS_REFRESH_MS = 15 * 1000

export function useNotarizationUploadsQuery(input: NotarizationUploadsInput) {
	return useQuery<NotarizationUploadsResult>({
		...api.notarizationLogs.uploads.queryOptions({ input, staleTime: 10 * 1000 }),
		placeholderData: keepPreviousData,
		refetchInterval: (query: { state: { error: unknown } }) =>
			query.state.error ? false : NOTARIZATION_UPLOADS_REFRESH_MS,
		refetchIntervalInBackground: false,
		refetchOnWindowFocus: true,
	})
}
