import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EnpCommissionApplication,
	ScheduleEnpCommissionSummaryHearing,
	SubmitEnpCommissionApplication,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useMyEnpCommissionApplicationsQuery() {
	return useQuery<EnpCommissionApplication[]>({
		...api.enpCommissionApplication.listMine.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useEnpCommissionApplicationsReviewQueueQuery() {
	return useQuery<EnpCommissionApplication[]>({
		...api.enpCommissionApplication.listForReview.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useEnpCommissionApplicationQuery(id: string | null) {
	return useQuery<EnpCommissionApplication>({
		...api.enpCommissionApplication.get.queryOptions({ input: { id: id ?? "__none__" } }),
		enabled: Boolean(id),
	})
}

export function useSubmitEnpCommissionApplicationMutation() {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (input: SubmitEnpCommissionApplication) =>
			(orpcClient as any).enpCommissionApplication.submit(input) as Promise<EnpCommissionApplication>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useScheduleEnpCommissionSummaryHearingMutation() {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (input: ScheduleEnpCommissionSummaryHearing) =>
			(orpcClient as any).enpCommissionApplication.scheduleSummaryHearing(
				input
			) as Promise<EnpCommissionApplication>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}
