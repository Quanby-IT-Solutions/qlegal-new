"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateSubOrgRestockPurchaseResult,
	CreditSubOrgTokensResult,
	EnpTokenGrantRequest,
	ListEnpTokenGrantRequestsResult,
	ListSubOrgTokenAllocationsResult,
	ListSubOrgTokenMembersResult,
	SubOrgRestockPaymentBrands,
	SubOrgRestockPurchaseStatus,
	SubOrgTokenAllocationRequest,
	SubOrgTokenGrantResult,
	SubOrgTokenPool,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import {
	readTlpeTransactionIdFromReturnUrl,
	storeTlpeCheckoutTransactionId,
	storeTlpeGatewayTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { orpcClient } from "@/services/orpc/client"
import { resolveTlpeTransactionIdForTokenPurchase } from "@/features/tokens/api/tokens.hooks"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = () => (orpcClient as any).subOrgTokens

export const subOrgTokenPoolQueryKey = ["sub-org-tokens", "pool"] as const
export const subOrgTokenAllocationsQueryKey = ["sub-org-tokens", "allocations"] as const
export const subOrgTokenGrantsQueryKey = ["sub-org-tokens", "grants"] as const
export const subOrgTokenMembersQueryKey = ["sub-org-tokens", "members"] as const
export const myEnpGrantRequestsQueryKey = ["sub-org-tokens", "enp-requests"] as const

/** Separate from personal token purchase so firm restock and ENP buys do not clash. */
export const LAST_SUB_ORG_RESTOCK_INTENT_KEY = "qlegal:sub-org-restock:last-intent-id"

export function subOrgRestockPurchaseStatusQueryKey(paymentIntentId: string): unknown[] {
	return ["sub-org-tokens", "restock", paymentIntentId]
}

function restockPurchaseStatusRequest(paymentIntentId: string, opts?: { forceSync?: boolean }) {
	const tlpeTransactionId = resolveTlpeTransactionIdForTokenPurchase(paymentIntentId)
	return {
		paymentIntentId,
		...(opts?.forceSync ? { syncFromRemote: true as const } : {}),
		...(tlpeTransactionId ? { tlpeTransactionId } : {}),
	}
}

function isTerminalRestockStatus(status: SubOrgRestockPurchaseStatus | undefined): boolean {
	if (!status) return false
	if (status.paid || status.status === "succeeded") return true
	return status.status === "failed" || status.status === "cancelled" || status.status === "refunded"
}

export function readStoredLastSubOrgRestockIntentId(): string | null {
	if (typeof window === "undefined") return null
	return sessionStorage.getItem(LAST_SUB_ORG_RESTOCK_INTENT_KEY)?.trim() || null
}

export function storeLastSubOrgRestockIntentId(paymentIntentId: string): void {
	if (typeof window === "undefined") return
	sessionStorage.setItem(LAST_SUB_ORG_RESTOCK_INTENT_KEY, paymentIntentId)
}

export function clearStoredLastSubOrgRestockIntentId(): void {
	if (typeof window === "undefined") return
	sessionStorage.removeItem(LAST_SUB_ORG_RESTOCK_INTENT_KEY)
}

export function patchSubOrgRestockPurchaseStatusCache(
	queryClient: ReturnType<typeof useQueryClient>,
	paymentIntentId: string,
	data: SubOrgRestockPurchaseStatus | CreateSubOrgRestockPurchaseResult
) {
	const status: SubOrgRestockPurchaseStatus = {
		paymentIntentId: data.paymentIntentId,
		status: data.status,
		paid: "paid" in data ? Boolean(data.paid) : data.status === "succeeded",
		amountPhp: data.amountPhp,
		tokensToCredit: data.tokensToCredit,
		checkoutUrl: data.checkoutUrl,
		qrCode: "qrCode" in data ? data.qrCode : undefined,
		selectedPaymentBrand: data.selectedPaymentBrand,
		availableTokens: "availableTokens" in data ? data.availableTokens : undefined,
		billerooInvoiceReference:
			"billerooInvoiceReference" in data ? data.billerooInvoiceReference : undefined,
		billerooPaymentEmail: "billerooPaymentEmail" in data ? data.billerooPaymentEmail : undefined,
	}
	queryClient.setQueryData(subOrgRestockPurchaseStatusQueryKey(paymentIntentId), status)
}

export function useSubOrgTokenPoolQuery(enabled = true) {
	return useQuery<SubOrgTokenPool>({
		queryKey: subOrgTokenPoolQueryKey,
		queryFn: () => api().getPool() as Promise<SubOrgTokenPool>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useSubOrgTokenAllocationsQuery(enabled = true) {
	return useQuery<ListSubOrgTokenAllocationsResult>({
		queryKey: subOrgTokenAllocationsQueryKey,
		queryFn: () =>
			api().listAllocations({ limit: 100 }) as Promise<ListSubOrgTokenAllocationsResult>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useApproveSubOrgTokenAllocationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string }) =>
			api().approveAllocation(input) as Promise<SubOrgTokenAllocationRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenAllocationsQueryKey })
			void queryClient.invalidateQueries({ queryKey: ["warehouse-tokens", "platform"] })
		},
	})
}

export function useRejectSubOrgTokenAllocationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string; reason?: string }) =>
			api().rejectAllocation(input) as Promise<SubOrgTokenAllocationRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: subOrgTokenAllocationsQueryKey }),
	})
}

export function useCreditSubOrgTokensMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { subOrgId: string; tokens: number }) =>
			api().creditSubOrgTokens(input) as Promise<CreditSubOrgTokensResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenAllocationsQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			void queryClient.invalidateQueries({ queryKey: ["warehouse-tokens", "platform"] })
		},
	})
}

export function useSubOrgTokenGrantQueueQuery(enabled = true) {
	return useQuery<ListEnpTokenGrantRequestsResult>({
		queryKey: subOrgTokenGrantsQueryKey,
		queryFn: () => api().listGrantQueue() as Promise<ListEnpTokenGrantRequestsResult>,
		enabled,
		staleTime: 10 * 1000,
	})
}

export function useSubOrgTokenMembersQuery(enabled = true) {
	return useQuery<ListSubOrgTokenMembersResult>({
		queryKey: subOrgTokenMembersQueryKey,
		queryFn: () => api().listMembers() as Promise<ListSubOrgTokenMembersResult>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useApproveEnpTokenGrantMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string }) =>
			api().approveGrant(input) as Promise<SubOrgTokenGrantResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenGrantsQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenMembersQueryKey })
		},
	})
}

export function useRejectEnpTokenGrantMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string; reason?: string }) =>
			api().rejectGrant(input) as Promise<EnpTokenGrantRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: subOrgTokenGrantsQueryKey }),
	})
}

export function useDirectEnpTokenGrantMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { enpUserId: string; tokens: number }) =>
			api().directGrant(input) as Promise<SubOrgTokenGrantResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenMembersQueryKey })
		},
	})
}

export function useMyEnpGrantRequestsQuery(enabled = true) {
	return useQuery<ListEnpTokenGrantRequestsResult>({
		queryKey: myEnpGrantRequestsQueryKey,
		queryFn: () => api().listMyEnpGrantRequests() as Promise<ListEnpTokenGrantRequestsResult>,
		enabled,
		staleTime: 10 * 1000,
	})
}

export function useCreateEnpGrantRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestedTokens: number }) =>
			api().createEnpGrantRequest(input) as Promise<EnpTokenGrantRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: myEnpGrantRequestsQueryKey }),
	})
}

export function useSubOrgRestockPaymentBrandsQuery(enabled = true) {
	return useQuery({
		queryKey: ["sub-org-tokens", "restock", "payment-brands"],
		enabled,
		queryFn: async () => api().listRestockPaymentBrands() as Promise<SubOrgRestockPaymentBrands>,
		staleTime: 60_000,
	})
}

/** Same polling / focus behavior as personal token purchase status. */
export function useSubOrgRestockPurchaseStatusQuery(
	paymentIntentId: string | null | undefined,
	opts?: { enabled?: boolean }
) {
	const id = paymentIntentId?.trim() || ""
	return useQuery({
		queryKey: subOrgRestockPurchaseStatusQueryKey(id),
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			const data = query.state.data as SubOrgRestockPurchaseStatus | undefined
			if (!data || isTerminalRestockStatus(data)) return false
			if (resolveTlpeTransactionIdForTokenPurchase(id)) return 4_000
			return unpaidTlpePaymentPollMs(data)
		},
		queryFn: async () =>
			api().getRestockPurchaseStatus(
				restockPurchaseStatusRequest(id)
			) as Promise<SubOrgRestockPurchaseStatus>,
	})
}

/**
 * After AltPayNet redirects to /admin/tokens?payment=return&paymentIntentId=…
 * Force-sync status (and pool) before return query params are stripped.
 */
export function useSubOrgRestockPurchaseReturnFromAltPayNet(handlers?: {
	onIntent?: (paymentIntentId: string) => void
	onPaid?: (status: SubOrgRestockPurchaseStatus) => void
}) {
	const queryClient = useQueryClient()
	const handlersRef = React.useRef(handlers)

	React.useEffect(() => {
		handlersRef.current = handlers
	}, [handlers])

	const syncFromReturn = React.useCallback(async () => {
		const params = new URLSearchParams(window.location.search)
		const intentId =
			params.get("paymentIntentId")?.trim() || readStoredLastSubOrgRestockIntentId() || ""
		if (!intentId) {
			await queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			return
		}

		storeLastSubOrgRestockIntentId(intentId)
		handlersRef.current?.onIntent?.(intentId)

		const returnGatewayId = readTlpeTransactionIdFromReturnUrl(window.location.search)
		if (returnGatewayId) {
			storeTlpeGatewayTransactionId(intentId, returnGatewayId)
		}

		try {
			let data: SubOrgRestockPurchaseStatus | null = null
			const deadline = Date.now() + 45_000
			let attempt = 0
			let lastForceAt = 0
			while (Date.now() < deadline) {
				const forceSync = attempt === 0 || Date.now() - lastForceAt >= 22_000
				if (forceSync) lastForceAt = Date.now()
				data = (await api().getRestockPurchaseStatus(
					restockPurchaseStatusRequest(intentId, { forceSync })
				)) as SubOrgRestockPurchaseStatus
				patchSubOrgRestockPurchaseStatusCache(queryClient, intentId, data)
				if (typeof data.availableTokens === "number") {
					queryClient.setQueryData(subOrgTokenPoolQueryKey, (prev: SubOrgTokenPool | undefined) =>
						prev ? { ...prev, availableTokens: data!.availableTokens! } : prev
					)
				}
				if (data.paid) {
					handlersRef.current?.onPaid?.(data)
					break
				}
				if (isTerminalRestockStatus(data)) {
					clearStoredLastSubOrgRestockIntentId()
					break
				}
				attempt += 1
				await new Promise(r => setTimeout(r, 3_000))
			}
		} catch {
			/** Keep polling via status query after return. */
		}

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey }),
			queryClient.invalidateQueries({ queryKey: subOrgRestockPurchaseStatusQueryKey(intentId) }),
		])
	}, [queryClient])

	useTlpePaymentReturnRefetch(syncFromReturn, "/admin/tokens")
}

/** Amount is locked into the hook (same pattern as personal Increase Qredits). */
export function useCreateSubOrgRestockPurchaseMutation(amountPhp: number | null) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { paymentOptionCode?: string }) => {
			if (amountPhp === null || amountPhp <= 0) {
				throw new Error("Enter a valid restock amount first")
			}
			return api().createRestockPurchase({
				amountPhp,
				...(input?.paymentOptionCode ? { paymentOptionCode: input.paymentOptionCode } : {}),
			}) as Promise<CreateSubOrgRestockPurchaseResult>
		},
		onSuccess: async result => {
			storeLastSubOrgRestockIntentId(result.paymentIntentId)
			storeTlpeCheckoutTransactionId(result.paymentIntentId, result.checkoutUrl)
			patchSubOrgRestockPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: subOrgRestockPurchaseStatusQueryKey(result.paymentIntentId),
				}),
				...(result.status === "succeeded"
					? [queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })]
					: []),
			])
		},
	})
}
