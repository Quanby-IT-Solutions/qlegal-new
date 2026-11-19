import { useQuery } from "@tanstack/react-query"

import type {
	AdminDailyDocumentAppointmentAnalytics,
	AdminDailyDocumentAppointmentAnalyticsInput,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminDailyDocumentAppointmentAnalyticsQuery(
	input: AdminDailyDocumentAppointmentAnalyticsInput
) {
	return useQuery<AdminDailyDocumentAppointmentAnalytics>({
		...api.admin.dailyDocumentAppointmentAnalytics.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
	})
}
