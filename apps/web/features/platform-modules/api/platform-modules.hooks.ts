"use client"

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"

import type {
	PlatformModuleStatus,
	PostpaidDefaultCreditLimit,
	SetPlatformModuleInput,
} from "@repo/contracts"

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
		getTokenPurchase: () => Promise<PlatformModuleStatus>
		setTokenPurchase: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getPayments: () => Promise<PlatformModuleStatus>
		setPayments: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getAltPayNet: () => Promise<PlatformModuleStatus>
		setAltPayNet: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getEnpApproveLimit: () => Promise<PlatformModuleStatus>
		setEnpApproveLimit: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getQueuedSignerAdmission: () => Promise<PlatformModuleStatus>
		setQueuedSignerAdmission: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getDailyLiveness: () => Promise<PlatformModuleStatus>
		setDailyLiveness: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		setEmailMfaDefault: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getPostpaidBilling: () => Promise<PlatformModuleStatus>
		setPostpaidBilling: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
		getPostpaidStatementPayment: () => Promise<PlatformModuleStatus>
		setPostpaidStatementPayment: (input: SetPlatformModuleInput) => Promise<PlatformModuleStatus>
	}
	tokens: {
		adminSetPostpaidDefaultCreditLimit: (
			input: PostpaidDefaultCreditLimit
		) => Promise<PostpaidDefaultCreditLimit>
	}
}

const modulesClient = orpcClient as PlatformModulesClient

function invalidateModule(queryClient: ReturnType<typeof useQueryClient>, getKey: () => QueryKey) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: getKey() }),
		queryClient.invalidateQueries({ queryKey: api.authProfile.getMe.key() }),
	])
}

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
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getCommissionApplications.key()),
	})
}

export function useCommissionApplicationsModuleEnabled(): boolean {
	const statusQ = useCommissionApplicationsModuleStatusQuery()
	return statusQ.data?.enabled === true
}

export function useNotarizeModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getNotarize.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetNotarizeModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setNotarize(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getNotarize.key()),
	})
}

export function useAppointmentsModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getAppointments.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetAppointmentsModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setAppointments(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getAppointments.key()),
	})
}

export function useTokenPurchaseModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getTokenPurchase.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetTokenPurchaseModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setTokenPurchase(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getTokenPurchase.key()),
	})
}

export function usePaymentsModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getPayments.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetPaymentsModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setPayments(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getPayments.key()),
	})
}

export function useAltPayNetModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getAltPayNet.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetAltPayNetModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setAltPayNet(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getAltPayNet.key()),
	})
}

export function usePostpaidBillingModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getPostpaidBilling.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetPostpaidBillingModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setPostpaidBilling(input),
		onSuccess: async () => {
			await Promise.all([
				invalidateModule(queryClient, () => api.platformModules.getPostpaidBilling.key()),
				queryClient.invalidateQueries({ queryKey: api.tokens.key() }),
			])
		},
	})
}

export function usePostpaidStatementPaymentModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getPostpaidStatementPayment.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetPostpaidStatementPaymentModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setPostpaidStatementPayment(input),
		onSuccess: async () => {
			await Promise.all([
				invalidateModule(queryClient, () =>
					api.platformModules.getPostpaidStatementPayment.key()
				),
				queryClient.invalidateQueries({ queryKey: api.tokens.key() }),
			])
		},
	})
}

export function usePostpaidDefaultCreditLimitQuery(enabled = true) {
	return useQuery<PostpaidDefaultCreditLimit>({
		...api.tokens.adminGetPostpaidDefaultCreditLimit.queryOptions({ staleTime: 30 * 1000 }),
		enabled,
	})
}

export function useSetPostpaidDefaultCreditLimitMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (creditLimitTokens: number) =>
			modulesClient.tokens.adminSetPostpaidDefaultCreditLimit({ creditLimitTokens }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.tokens.key() })
		},
	})
}

export function useEnpApproveLimitStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getEnpApproveLimit.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetEnpApproveLimitMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setEnpApproveLimit(input),
		onSuccess: async () => {
			await Promise.all([
				invalidateModule(queryClient, () => api.platformModules.getEnpApproveLimit.key()),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
			])
		},
	})
}

export function useQueuedSignerAdmissionStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getQueuedSignerAdmission.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetQueuedSignerAdmissionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setQueuedSignerAdmission(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getQueuedSignerAdmission.key()),
	})
}

export function useDailyLivenessModuleStatusQuery() {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getDailyLiveness.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useSetDailyLivenessModuleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setDailyLiveness(input),
		onSuccess: async () =>
			invalidateModule(queryClient, () => api.platformModules.getDailyLiveness.key()),
	})
}

export function useEmailMfaDefaultStatusQuery(enabled = true) {
	return useQuery<PlatformModuleStatus>({
		...api.platformModules.getEmailMfaDefault.queryOptions({ staleTime: 30 * 1000 }),
		enabled,
	})
}

export function useSetEmailMfaDefaultMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetPlatformModuleInput) =>
			modulesClient.platformModules.setEmailMfaDefault(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.platformModules.getEmailMfaDefault.key() }),
				queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() }),
				queryClient.invalidateQueries({ queryKey: api.emailMfa.key() }),
			])
		},
	})
}
