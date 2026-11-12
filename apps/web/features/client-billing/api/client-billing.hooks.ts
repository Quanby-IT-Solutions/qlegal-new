"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	ClientBillingAccount,
	ClientBillingAccountDetail,
	ClientBillingAccountStatus,
	ClientBillingEligibility,
	ClientBillingRetainer,
	ClientBillingStatementDetail,
	GrantClientBillingAccountInput,
	ListAvailableBillingCompaniesResult,
	ListClientBillingAccountsResult,
	ListClientBillingEligibleClientsResult,
	ListMyClientBillingStatementsResult,
	SetClientBillingRetainerInput,
	UpdateClientBillingAccountInput,
	UpdateClientBillingRetainerCoverageInput,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const billingApi = () => (orpcClient as any).clientBilling

export function useBillingAccountsQuery(status?: ClientBillingAccountStatus) {
	return useQuery<ListClientBillingAccountsResult>({
		queryKey: ["client-billing", "accounts", status ?? "all"],
		queryFn: () => billingApi().listAccounts(status ? { status } : {}),
	})
}

export function useBillingAccountQuery(accountId: string, enabled = true) {
	return useQuery<ClientBillingAccountDetail>({
		queryKey: ["client-billing", "account", accountId],
		queryFn: () => billingApi().getAccount({ accountId }),
		enabled: enabled && Boolean(accountId),
	})
}

export function useBillingEligibleClientsQuery(search: string, enabled: boolean) {
	return useQuery<ListClientBillingEligibleClientsResult>({
		queryKey: ["client-billing", "eligible-clients", search],
		queryFn: () => billingApi().listEligibleClients(search.trim() ? { search: search.trim() } : {}),
		enabled,
	})
}

export function useClientBillingEligibilityQuery(
	clientUserId: string | undefined,
	enabled: boolean
) {
	return useQuery<ClientBillingEligibility>({
		queryKey: ["client-billing", "eligibility", clientUserId],
		queryFn: () => billingApi().getClientEligibility({ clientUserId }),
		enabled: enabled && Boolean(clientUserId),
	})
}

export function useAvailableBillingCompaniesQuery(
	enabled: boolean,
	enpUserId?: string | null
) {
	const trimmedEnpId = enpUserId?.trim() || undefined
	return useQuery<ListAvailableBillingCompaniesResult>({
		queryKey: ["client-billing", "available-companies", trimmedEnpId ?? "self"],
		queryFn: () =>
			billingApi().listAvailableCompanies(trimmedEnpId ? { enpUserId: trimmedEnpId } : {}),
		enabled,
	})
}

export function useMyBillingAccountsQuery() {
	return useQuery<ListClientBillingAccountsResult>({
		queryKey: ["client-billing", "my-accounts"],
		queryFn: () => billingApi().listMyAccounts(),
	})
}

export function useMyBillingStatementsQuery() {
	return useQuery<ListMyClientBillingStatementsResult>({
		queryKey: ["client-billing", "my-statements"],
		queryFn: () => billingApi().listMyStatements({}),
	})
}

export function useBillingStatementQuery(statementId: string) {
	return useQuery<ClientBillingStatementDetail>({
		queryKey: ["client-billing", "statement", statementId],
		queryFn: () => billingApi().getStatement({ statementId }),
		enabled: Boolean(statementId),
	})
}

export function useGrantBillingAccountMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: GrantClientBillingAccountInput): Promise<ClientBillingAccount> =>
			billingApi().grantAccount(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useSetBillingRetainerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: SetClientBillingRetainerInput): Promise<ClientBillingRetainer> =>
			billingApi().setRetainer(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useEndBillingRetainerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (accountId: string) => billingApi().endRetainer({ accountId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useUpdateBillingRetainerCoverageMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: UpdateClientBillingRetainerCoverageInput): Promise<ClientBillingRetainer> =>
			billingApi().updateRetainerCoverage(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useUpdateBillingAccountMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: UpdateClientBillingAccountInput) => billingApi().updateAccount(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useFirmBillingAccountsQuery(status?: ClientBillingAccountStatus) {
	return useQuery<ListClientBillingAccountsResult>({
		queryKey: ["client-billing", "firm-accounts", status ?? "all"],
		queryFn: () => billingApi().listFirmAccounts(status ? { status } : {}),
	})
}

export function useFirmBillingAccountQuery(accountId: string, enabled = true) {
	return useQuery<ClientBillingAccountDetail>({
		queryKey: ["client-billing", "firm-account", accountId],
		queryFn: () => billingApi().getFirmAccount({ accountId }),
		enabled: enabled && Boolean(accountId),
	})
}

export function useGrantFirmBillingAccountMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: GrantClientBillingAccountInput): Promise<ClientBillingAccount> =>
			billingApi().grantFirmAccount(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useSetFirmBillingRetainerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: SetClientBillingRetainerInput): Promise<ClientBillingRetainer> =>
			billingApi().setFirmRetainer(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useEndFirmBillingRetainerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (accountId: string) => billingApi().endFirmRetainer({ accountId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useUpdateFirmBillingRetainerCoverageMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: UpdateClientBillingRetainerCoverageInput): Promise<ClientBillingRetainer> =>
			billingApi().updateFirmRetainerCoverage(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}

export function useUpdateFirmBillingAccountMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: UpdateClientBillingAccountInput) => billingApi().updateFirmAccount(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["client-billing"] })
		},
	})
}
