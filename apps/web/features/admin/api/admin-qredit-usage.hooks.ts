import { useQuery } from "@tanstack/react-query"

import type {
	AdminGetQreditUsageSummaryInput,
	AdminListQreditUsageInput,
	AdminListQreditUsageResult,
	AdminQreditUsageSummaryResult,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminQreditUsageSummaryQuery(
	input: AdminGetQreditUsageSummaryInput,
	enabled = true
) {
	return useQuery<AdminQreditUsageSummaryResult>({
		...api.admin.getQreditUsageSummary.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
		enabled,
	})
}

export function useAdminQreditUsageListQuery(input: AdminListQreditUsageInput, enabled = true) {
	return useQuery<AdminListQreditUsageResult>({
		...api.admin.listQreditUsage.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
		enabled,
	})
}
