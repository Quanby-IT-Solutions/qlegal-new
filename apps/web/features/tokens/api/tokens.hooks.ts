"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateTokenPurchaseResult,
	MeetingPaymentBrands,
	TokenBalance,
	TokenListLedgerResult,
	TokenPurchaseStatus,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const tokensApi = () => (orpcClient as any).tokens

export const LAST_TOKEN_PURCHASE_INTENT_KEY = "qlegal:token-purchase:last-intent-id"

export function tokenPurchaseStatusQueryKey(paymentIntentId: string): unknown[] {
	return ["tokens", "purchase", paymentIntentId]
}

export function readStoredLastTokenPurchaseIntentId(): string | null {
	if (typeof window === "undefined") return null
	return sessionStorage.getItem(LAST_TOKEN_PURCHASE_INTENT_KEY)?.trim() || null
}

export function storeLastTokenPurchaseIntentId(paymentIntentId: string): void {
	if (typeof window === "undefined") return
	sessionStorage.setItem(LAST_TOKEN_PURCHASE_INTENT_KEY, paymentIntentId)
}

export function clearStoredLastTokenPurchaseIntentId(): void {
	if (typeof window === "undefined") return
	sessionStorage.removeItem(LAST_TOKEN_PURCHASE_INTENT_KEY)
}

export function patchTokenBalanceCache(
	queryClient: ReturnType<typeof useQueryClient>,
	availableTokens: number
) {
	queryClient.setQueryData(["tokens"], (prev: TokenBalance | undefined) =>
		prev
			? { ...prev, availableTokens }
			: {
					availableTokens,
					recentLedger: [],
				}
	)
}

export function patchTokenPurchaseStatusCache(
	queryClient: ReturnType<typeof useQueryClient>,
	paymentIntentId: string,
	data: TokenPurchaseStatus | CreateTokenPurchaseResult
) {
	const status: TokenPurchaseStatus = {
		paymentIntentId: data.paymentIntentId,
		status: data.status,
		paid: "paid" in data ? Boolean(data.paid) : data.status === "succeeded",
		amountPhp: data.amountPhp,
		tokensToCredit: data.tokensToCredit,
		checkoutUrl: data.checkoutUrl,
		qrCode: data.qrCode,
		selectedPaymentBrand: data.selectedPaymentBrand,
		availableTokens: "availableTokens" in data ? data.availableTokens : undefined,
	}
	queryClient.setQueryData(tokenPurchaseStatusQueryKey(paymentIntentId), status)
}

export function useTokenBalanceQuery(enabled = true) {
	return useQuery({
		queryKey: ["tokens"],
		enabled,
		staleTime: 0,
		refetchOnWindowFocus: true,
		queryFn: async () => tokensApi().get() as Promise<TokenBalance>,
	})
}

export function useTokenLedgerQuery(enabled = true, limit = 50) {
	return useQuery({
		queryKey: ["tokens", "ledger", limit],
		enabled,
		queryFn: async () => tokensApi().listLedger({ limit }) as Promise<TokenListLedgerResult>,
	})
}

export function useTokenPaymentBrandsQuery(enabled = true) {
	return useQuery({
		queryKey: ["tokens", "payment-brands"],
		enabled,
		queryFn: async () => tokensApi().listPaymentBrands() as Promise<MeetingPaymentBrands>,
		staleTime: 60_000,
	})
}

/** Same polling / focus behavior as CTC payment status. */
export function useTokenPurchaseStatusQuery(
	paymentIntentId: string | null | undefined,
	opts?: { enabled?: boolean }
) {
	const id = paymentIntentId?.trim() || ""
	return useQuery({
		queryKey: tokenPurchaseStatusQueryKey(id),
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			return unpaidTlpePaymentPollMs(query.state.data as TokenPurchaseStatus | undefined)
		},
		queryFn: async () =>
			tokensApi().getPurchaseStatus({
				paymentIntentId: id,
				syncFromRemote: true,
			}) as Promise<TokenPurchaseStatus>,
	})
}

/**
 * After AltPayNet redirects to /profile?payment=return&paymentIntentId=…
 * Force-sync status (and balance) before the return query params are stripped — mirrors CTC.
 */
export function useTokenPurchaseReturnFromAltPayNet(handlers?: {
	onIntent?: (paymentIntentId: string) => void
	onPaid?: (status: TokenPurchaseStatus) => void
}) {
	const queryClient = useQueryClient()
	const handlersRef = React.useRef(handlers)

	React.useEffect(() => {
		handlersRef.current = handlers
	}, [handlers])

	const syncFromReturn = React.useCallback(async () => {
		const params = new URLSearchParams(window.location.search)
		const intentId =
			params.get("paymentIntentId")?.trim() ||
			readStoredLastTokenPurchaseIntentId() ||
			""
		if (!intentId) {
			await queryClient.invalidateQueries({ queryKey: ["tokens"] })
			return
		}

		storeLastTokenPurchaseIntentId(intentId)
		handlersRef.current?.onIntent?.(intentId)

		try {
			const data = (await tokensApi().getPurchaseStatus({
				paymentIntentId: intentId,
				syncFromRemote: true,
			})) as TokenPurchaseStatus
			patchTokenPurchaseStatusCache(queryClient, intentId, data)
			if (typeof data.availableTokens === "number") {
				patchTokenBalanceCache(queryClient, data.availableTokens)
			}
			if (data.paid) {
				handlersRef.current?.onPaid?.(data)
			}
		} catch {
			/** Keep polling via status query after return. */
		}

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["tokens"] }),
			queryClient.invalidateQueries({ queryKey: tokenPurchaseStatusQueryKey(intentId) }),
		])
	}, [queryClient])

	useTlpePaymentReturnRefetch(syncFromReturn, "/profile?focus=tokens")
}

export function useCreateTokenPurchaseMutation(amountPhp: number | null) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { paymentOptionCode?: string }) => {
			if (amountPhp === null || amountPhp <= 0) {
				throw new Error("Enter a valid token purchase amount first")
			}
			return tokensApi().purchase({
				amountPhp,
				...(input?.paymentOptionCode ? { paymentOptionCode: input.paymentOptionCode } : {}),
			}) as Promise<CreateTokenPurchaseResult>
		},
		onSuccess: async result => {
			storeLastTokenPurchaseIntentId(result.paymentIntentId)
			patchTokenPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await queryClient.invalidateQueries({
				queryKey: tokenPurchaseStatusQueryKey(result.paymentIntentId),
			})
		},
	})
}
