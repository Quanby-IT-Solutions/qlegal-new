"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CommissionApplicationsModuleStatus,
	SetCommissionApplicationsModuleInput,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useCommissionApplicationsModuleStatusQuery() {
	return useQuery<CommissionApplicationsModuleStatus>({
		...api.platformModules.getCommissionApplications.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useSetCommissionApplicationsModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetCommissionApplicationsModuleInput) =>
			(
				orpcClient as {
					platformModules: {
						setCommissionApplications: (
							input: SetCommissionApplicationsModuleInput
						) => Promise<CommissionApplicationsModuleStatus>
					}
				}
			).platformModules.setCommissionApplications(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.platformModules.getCommissionApplications.key(),
				}),
				queryClient.invalidateQueries({ queryKey: api.authProfile.getMe.key() }),
			])
		},
	})
}

/** Convenience: true when the module is enabled (defaults false while loading). */
export function useCommissionApplicationsModuleEnabled(): boolean {
	const statusQ = useCommissionApplicationsModuleStatusQuery()
	return statusQ.data?.enabled === true
}
