"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { PlatformModuleStatus, SetPlatformModuleInput } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type PlatformModulesClient = {
	platformModules: {
		getCommissionApplications: () => Promise<PlatformModuleStatus>
		setCommissionApplications: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getNotarize: () => Promise<PlatformModuleStatus>
		setNotarize: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getAppointments: () => Promise<PlatformModuleStatus>
		setAppointments: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
	}
}

const modulesClient = orpcClient as PlatformModulesClient

export function useCommissionApplicationsModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getCommissionApplications.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useSetCommissionApplicationsModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setCommissionApplications(input),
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

export function useNotarizeModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getNotarize.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useSetNotarizeModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setNotarize(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.platformModules.getNotarize.key(),
				}),
				queryClient.invalidateQueries({ queryKey: api.authProfile.getMe.key() }),
			])
		},
	})
}

export function useAppointmentsModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getAppointments.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useSetAppointmentsModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setAppointments(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.platformModules.getAppointments.key(),
				}),
				queryClient.invalidateQueries({ queryKey: api.authProfile.getMe.key() }),
			])
		},
	})
}
