import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type {
	ConsultationLogRow,
	ConsultationLogsResult,
	ConsultationLogStage,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export type ConsultationLogsInput = {
	from?: string
	to?: string
	q?: string
	stage?: ConsultationLogStage
	enpUserId?: string
	limit?: number
	offset?: number
}

export const CONSULTATION_LOGS_REFRESH_MS = 15 * 1000

export function useConsultationLogsQuery(input: ConsultationLogsInput) {
	return useQuery<ConsultationLogsResult>({
		...api.consultationLogs.list.queryOptions({ input, staleTime: 10 * 1000 }),
		placeholderData: keepPreviousData,
		refetchInterval: (query: { state: { error: unknown } }) =>
			query.state.error ? false : CONSULTATION_LOGS_REFRESH_MS,
		refetchIntervalInBackground: false,
		refetchOnWindowFocus: true,
	})
}

export function consultationLogsQueryKey() {
	return api.consultationLogs.key()
}
