"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AddClientBillingAdjustmentInput,
	ClientBillingAccount,
	ClientBillingAccountDetail,
	ClientBillingAccountStatus,
	ClientBillingEligibility,
	ClientBillingEligibleClient,
	ClientBillingPayment,
	ClientBillingPaymentProofUrl,
	ClientBillingStatement,
	ClientBillingStatementDetail,
	GrantClientBillingAccountInput,
	ListMyClientBillingStatementsResult,
	RecordClientBillingPaymentInput,
	RejectClientBillingPaymentInput,
	SubmitClientBillingPaymentInput,
	UpdateClientBillingAccountInput,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const clientBillingApi = () => (orpcClient as any).clientBilling

export const CLIENT_BILLING_QUERY_KEY = ["clientBilling"] as const

const keys = {
	accounts: (status?: ClientBillingAccountStatus) =>
		[...CLIENT_BILLING_QUERY_KEY, "accounts", status ?? "all"] as const,
	account: (accountId: string) => [...CLIENT_BILLING_QUERY_KEY, "account", accountId] as const,
	eligibleClients: (search: string) =>
		[...CLIENT_BILLING_QUERY_KEY, "eligibleClients", search] as const,
	eligibility: (clientUserId: string, enpUserId?: string) =>
		[...CLIENT_BILLING_QUERY_KEY, "eligibility", clientUserId, enpUserId ?? "self"] as const,
	myAccounts: () => [...CLIENT_BILLING_QUERY_KEY, "me", "accounts"] as const,
	myStatements: (accountId?: string) =>
		[...CLIENT_BILLING_QUERY_KEY, "me", "statements", accountId ?? "all"] as const,
	statement: (statementId: string) =>
		[...CLIENT_BILLING_QUERY_KEY, "statement", statementId] as const,
}

function useInvalidateClientBilling() {
	const queryClient = useQueryClient()
	return React.useCallback(
		() => queryClient.invalidateQueries({ queryKey: CLIENT_BILLING_QUERY_KEY }),
		[queryClient]
	)
}

/** ENP (or a secretary acting for `enpUserId`): can a quote be billed to this client? */
export function useClientBillingEligibilityQuery(
	clientUserId: string | null | undefined,
	opts?: { enpUserId?: string | null; enabled?: boolean }
) {
	const id = clientUserId?.trim() ?? ""
	const enpUserId = opts?.enpUserId?.trim() || undefined
	return useQuery({
		queryKey: keys.eligibility(id, enpUserId),
		enabled: Boolean(id) && (opts?.enabled ?? true),
		queryFn: async () =>
			clientBillingApi().getClientEligibility({
				clientUserId: id,
				...(enpUserId ? { enpUserId } : {}),
			}) as Promise<ClientBillingEligibility>,
	})
}

export function useClientBillingAccountsQuery(status?: ClientBillingAccountStatus) {
	return useQuery({
		queryKey: keys.accounts(status),
		queryFn: async () => {
			const result = (await clientBillingApi().listAccounts(status ? { status } : {})) as {
				items: ClientBillingAccount[]
			}
			return result.items
		},
	})
}

export function useClientBillingAccountQuery(accountId: string) {
	return useQuery({
		queryKey: keys.account(accountId),
		enabled: Boolean(accountId),
		queryFn: async () =>
			clientBillingApi().getAccount({ accountId }) as Promise<ClientBillingAccountDetail>,
	})
}

export function useClientBillingEligibleClientsQuery(search: string, enabled = true) {
	const term = search.trim()
	return useQuery({
		queryKey: keys.eligibleClients(term),
		enabled,
		queryFn: async () => {
			const result = (await clientBillingApi().listEligibleClients(
				term ? { search: term } : {}
			)) as { items: ClientBillingEligibleClient[] }
			return result.items
		},
	})
}

export function useGrantClientBillingAccountMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (input: GrantClientBillingAccountInput) =>
			clientBillingApi().grantAccount(input) as Promise<ClientBillingAccount>,
		onSuccess: () => invalidate(),
	})
}

export function useUpdateClientBillingAccountMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (input: UpdateClientBillingAccountInput) =>
			clientBillingApi().updateAccount(input) as Promise<ClientBillingAccount>,
		onSuccess: () => invalidate(),
	})
}

export function useAddClientBillingAdjustmentMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (input: AddClientBillingAdjustmentInput) =>
			clientBillingApi().addAdjustment(input) as Promise<ClientBillingAccountDetail>,
		onSuccess: () => invalidate(),
	})
}

export function useConfirmClientBillingPaymentMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (paymentId: string) =>
			clientBillingApi().confirmPayment({ paymentId }) as Promise<ClientBillingPayment>,
		onSuccess: () => invalidate(),
	})
}

export function useRejectClientBillingPaymentMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (input: RejectClientBillingPaymentInput) =>
			clientBillingApi().rejectPayment(input) as Promise<ClientBillingPayment>,
		onSuccess: () => invalidate(),
	})
}

export function useRecordClientBillingPaymentMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (input: RecordClientBillingPaymentInput) =>
			clientBillingApi().recordManualPayment(input) as Promise<ClientBillingPayment>,
		onSuccess: () => invalidate(),
	})
}

export function useVoidClientBillingStatementMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (statementId: string) =>
			clientBillingApi().voidStatement({ statementId }) as Promise<ClientBillingStatement>,
		onSuccess: () => invalidate(),
	})
}

export function useMyClientBillingAccountsQuery(enabled = true) {
	return useQuery({
		queryKey: keys.myAccounts(),
		enabled,
		queryFn: async () => {
			const result = (await clientBillingApi().listMyAccounts()) as {
				items: ClientBillingAccount[]
			}
			return result.items
		},
	})
}

export function useMyClientBillingStatementsQuery(accountId?: string) {
	return useQuery({
		queryKey: keys.myStatements(accountId),
		queryFn: async () => {
			const result = (await clientBillingApi().listMyStatements(
				accountId ? { accountId } : {}
			)) as ListMyClientBillingStatementsResult
			return result.items
		},
	})
}

export function useClientBillingStatementQuery(statementId: string) {
	return useQuery({
		queryKey: keys.statement(statementId),
		enabled: Boolean(statementId),
		queryFn: async () =>
			clientBillingApi().getStatement({ statementId }) as Promise<ClientBillingStatementDetail>,
	})
}

export function useSubmitClientBillingPaymentMutation() {
	const invalidate = useInvalidateClientBilling()
	return useMutation({
		mutationFn: async (input: SubmitClientBillingPaymentInput) =>
			clientBillingApi().submitStatementPayment(input) as Promise<ClientBillingPayment>,
		onSuccess: () => invalidate(),
	})
}

export async function fetchClientBillingPaymentProofUrl(
	paymentId: string
): Promise<ClientBillingPaymentProofUrl> {
	return clientBillingApi().getPaymentProofUrl({ paymentId }) as Promise<ClientBillingPaymentProofUrl>
}

const CLIENT_BILLING_EVENTS = [
	"client-billing:account-updated",
	"client-billing:statement-updated",
	"client-billing:payment-updated",
] as const

/** Refresh billing account and statement views when the other party changes them. */
export function useClientBillingRealtimeSync(enabled = true) {
	const invalidate = useInvalidateClientBilling()
	React.useEffect(() => {
		if (!enabled) return
		const unsubscribers = CLIENT_BILLING_EVENTS.map(event =>
			subscribeQlegalEvent(event, () => {
				void invalidate()
			})
		)
		return () => {
			for (const unsubscribe of unsubscribers) unsubscribe()
		}
	}, [enabled, invalidate])
}
