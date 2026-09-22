import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateWalletTopUpResult,
	MeetingPaymentBrands,
	Wallet,
	WalletListLedgerResult,
	WalletTopUpStatus,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import {
	readStoredTlpeCheckoutTransactionId,
	readTlpeTransactionIdFromReturnUrl,
	storeTlpeGatewayTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { orpcClient } from "@/services/orpc/client"

const LAST_WALLET_TOPUP_INTENT_KEY = "qlegal:wallet-topup:last-intent-id"

function invalidateWalletRelatedQueries(queryClient: ReturnType<typeof useQueryClient>) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["wallet"] }),
		queryClient.invalidateQueries({
			predicate: query => {
				const key = JSON.stringify(query.queryKey)
				return (
					key.includes("getBookingQuotePaymentStatus") ||
					key.includes("getMeetingPaymentStatus") ||
					key.includes("appointment.get") ||
					key.includes("appointment.list") ||
					key.includes("documentReviewRequest.list") ||
					key.includes("getUploadLimitPaymentStatus")
				)
			},
		}),
	])
}

export function walletTopUpStatusQueryKey(paymentIntentId: string) {
	return ["wallet", "top-up", paymentIntentId] as const
}

export function patchWalletBalanceCache(
	queryClient: ReturnType<typeof useQueryClient>,
	availableBalancePhp: number
) {
	queryClient.setQueryData(["wallet"], (prev: Wallet | undefined) =>
		prev
			? { ...prev, availableBalancePhp }
			: {
					availableBalancePhp,
					recentLedger: [],
					pendingRefundPhp: 0,
				}
	)
}

export function resolveTlpeTransactionIdForWalletTopUp(
	paymentIntentId: string,
	search = typeof window !== "undefined" ? window.location.search : ""
): string | undefined {
	const id = paymentIntentId.trim()
	if (!id) return undefined
	return (
		readTlpeTransactionIdFromReturnUrl(search) ||
		readStoredTlpeCheckoutTransactionId(id) ||
		undefined
	)
}

function walletTopUpStatusRequest(paymentIntentId: string, opts?: { forceSync?: boolean }) {
	const tlpeTransactionId = resolveTlpeTransactionIdForWalletTopUp(paymentIntentId)
	return {
		paymentIntentId,
		...(opts?.forceSync ? { syncFromRemote: true as const } : {}),
		...(tlpeTransactionId ? { tlpeTransactionId } : {}),
	}
}

export function readStoredLastWalletTopUpIntentId(): string | null {
	if (typeof window === "undefined") return null
	return sessionStorage.getItem(LAST_WALLET_TOPUP_INTENT_KEY)?.trim() || null
}

export function storeLastWalletTopUpIntentId(paymentIntentId: string): void {
	sessionStorage.setItem(LAST_WALLET_TOPUP_INTENT_KEY, paymentIntentId)
}

export function clearStoredLastWalletTopUpIntentId(): void {
	sessionStorage.removeItem(LAST_WALLET_TOPUP_INTENT_KEY)
}

function isTerminalWalletTopUpStatus(status: WalletTopUpStatus | undefined): boolean {
	if (!status) return false
	return (
		status.paid ||
		status.status === "succeeded" ||
		status.status === "failed" ||
		status.status === "cancelled" ||
		status.status === "refunded"
	)
}

export function useWalletQuery(enabled = true) {
	return useQuery({
		queryKey: ["wallet"],
		enabled,
		queryFn: async () => (orpcClient as any).wallet.get() as Promise<Wallet>,
	})
}

export function useWalletLedgerQuery(enabled = true, limit = 50) {
	return useQuery({
		queryKey: ["wallet", "ledger", limit],
		enabled,
		queryFn: async () =>
			(orpcClient as any).wallet.listLedger({ limit }) as Promise<WalletListLedgerResult>,
	})
}

export function useApplyWalletToQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			(orpcClient as any).wallet.applyToQuote({ appointmentId }),
		onSuccess: async () => {
			await invalidateWalletRelatedQueries(queryClient)
		},
	})
}

export function useRemoveWalletFromQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			(orpcClient as any).wallet.removeFromQuote({ appointmentId }),
		onSuccess: async () => {
			await invalidateWalletRelatedQueries(queryClient)
		},
	})
}

export function useRequestWalletRefundMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (amountPhp?: number) =>
			(orpcClient as any).wallet.requestRefund(
				amountPhp !== undefined ? { amountPhp } : {}
			) as Promise<{
				requestedPhp: number
				availableBalancePhp: number
				refundRequestIds: string[]
			}>,
		onSuccess: async () => {
			await invalidateWalletRelatedQueries(queryClient)
		},
	})
}

export function useCreateCancellationFeePaymentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { appointmentId: string }) =>
			(orpcClient as any).wallet.createCancellationFeePayment(input),
		onSuccess: async () => {
			await invalidateWalletRelatedQueries(queryClient)
		},
	})
}

export function useWalletTopUpBrandsQuery(enabled = true) {
	return useQuery({
		queryKey: ["wallet", "top-up", "brands"],
		enabled,
		staleTime: 60_000,
		queryFn: async () =>
			(orpcClient as any).wallet.listTopUpBrands() as Promise<MeetingPaymentBrands>,
	})
}

export function useWalletTopUpStatusQuery(
	paymentIntentId: string | null | undefined,
	opts?: { enabled?: boolean }
) {
	const queryClient = useQueryClient()
	const id = paymentIntentId?.trim() || ""
	return useQuery({
		queryKey: walletTopUpStatusQueryKey(id),
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			const data = query.state.data as WalletTopUpStatus | undefined
			if (!data || isTerminalWalletTopUpStatus(data)) return false
			if (resolveTlpeTransactionIdForWalletTopUp(id)) return 4_000
			return unpaidTlpePaymentPollMs(data)
		},
		queryFn: async () => {
			const data = (await (orpcClient as any).wallet.getTopUpStatus(
				walletTopUpStatusRequest(id)
			)) as WalletTopUpStatus
			if (typeof data.availableBalancePhp === "number") {
				patchWalletBalanceCache(queryClient, data.availableBalancePhp)
			}
			return data
		},
	})
}

export function useCreateWalletTopUpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { amountPhp: number; paymentOptionCode?: string }) =>
			(orpcClient as any).wallet.createTopUp(input) as Promise<CreateWalletTopUpResult>,
		onSuccess: async result => {
			storeLastWalletTopUpIntentId(result.paymentIntentId)
			queryClient.setQueryData(walletTopUpStatusQueryKey(result.paymentIntentId), {
				paymentIntentId: result.paymentIntentId,
				status: result.status,
				paid: result.status === "succeeded",
				amountPhp: result.amountPhp,
				checkoutUrl: result.checkoutUrl,
				qrCode: result.qrCode ?? null,
				selectedPaymentBrand: result.selectedPaymentBrand ?? null,
			} satisfies WalletTopUpStatus)
			if (result.status === "succeeded") {
				await invalidateWalletRelatedQueries(queryClient)
			}
		},
	})
}

/**
 * After AltPayNet redirects to /book-appointments?payment=return&paymentIntentId=…
 * Force-sync status (and peso balance) before return query params are stripped.
 */
export function useWalletTopUpReturnFromAltPayNet(handlers?: {
	onIntent?: (paymentIntentId: string) => void
	onPaid?: (status: WalletTopUpStatus) => void
}) {
	const queryClient = useQueryClient()
	const handlersRef = React.useRef(handlers)

	React.useEffect(() => {
		handlersRef.current = handlers
	}, [handlers])

	const syncFromReturn = React.useCallback(async () => {
		const params = new URLSearchParams(window.location.search)
		const intentId =
			params.get("paymentIntentId")?.trim() || readStoredLastWalletTopUpIntentId() || ""
		if (!intentId) {
			await invalidateWalletRelatedQueries(queryClient)
			return
		}

		storeLastWalletTopUpIntentId(intentId)
		handlersRef.current?.onIntent?.(intentId)

		const returnGatewayId = readTlpeTransactionIdFromReturnUrl(window.location.search)
		if (returnGatewayId) {
			storeTlpeGatewayTransactionId(intentId, returnGatewayId)
		}

		try {
			let data: WalletTopUpStatus | null = null
			const deadline = Date.now() + 45_000
			let attempt = 0
			let lastForceAt = 0
			while (Date.now() < deadline) {
				const forceSync = attempt === 0 || Date.now() - lastForceAt >= 22_000
				if (forceSync) lastForceAt = Date.now()
				data = (await (orpcClient as any).wallet.getTopUpStatus(
					walletTopUpStatusRequest(intentId, { forceSync })
				)) as WalletTopUpStatus
				queryClient.setQueryData(walletTopUpStatusQueryKey(intentId), data)
				if (typeof data.availableBalancePhp === "number") {
					patchWalletBalanceCache(queryClient, data.availableBalancePhp)
				}
				if (data.paid) {
					handlersRef.current?.onPaid?.(data)
					clearStoredLastWalletTopUpIntentId()
					break
				}
				if (isTerminalWalletTopUpStatus(data)) {
					clearStoredLastWalletTopUpIntentId()
					break
				}
				attempt += 1
				await new Promise(r => setTimeout(r, 3_000))
			}
		} catch {
			/** Status query continues polling. */
		}

		await invalidateWalletRelatedQueries(queryClient)
	}, [queryClient])

	/** Callback URL for wallet top-up is /book-appointments (see tlpeWalletTopUpCallbackUrl). */
	useTlpePaymentReturnRefetch(syncFromReturn, "/book-appointments")
}
