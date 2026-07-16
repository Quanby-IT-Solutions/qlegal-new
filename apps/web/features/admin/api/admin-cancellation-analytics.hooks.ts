import { useQuery } from "@tanstack/react-query"

import type {
	AdminCancellationAnalytics,
	AdminCancellationAnalyticsInput,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminCancellationAnalyticsQuery(input: AdminCancellationAnalyticsInput) {
	return useQuery<AdminCancellationAnalytics>({
		...api.admin.cancellationAnalytics.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
	})
}
