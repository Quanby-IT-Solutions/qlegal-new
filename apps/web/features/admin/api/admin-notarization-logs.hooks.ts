import { useQuery } from "@tanstack/react-query"

import type { NotarizationLogRow, NotarizationLogsResult } from "@repo/contracts"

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
