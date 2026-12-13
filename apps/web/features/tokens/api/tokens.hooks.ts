"use client"

import * as React from "react"
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	AdminExternalTokenPurchase,
	AdminExternalTokenPurchaseFilter,
	AdminListExternalTokenPurchasesResult,
	CreateTokenPurchaseResult,
	ExternalTokenPurchaseProofUrl,
	ListPostpaidStatementsResult,
	ListPostpaidUsageResult,
	MeetingPaymentBrands,
	OpenExternalTokenPurchase,
	PostpaidReloadRequest,
	PostpaidSummary,
	PostpaidWaiveRequest,
	TokenBalance,
	TokenListLedgerResult,
	TokenPostpaidState,
	TokenPurchaseStatus,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import {
	readStoredTlpeCheckoutTransactionId,
	readTlpeTransactionIdFromReturnUrl,
	storeTlpeCheckoutTransactionId,
	storeTlpeGatewayTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

import {
	buildPostpaidInvoiceCsvPreview,
	buildPostpaidInvoicePdfPreview,
	type PostpaidInvoicePreview,
} from "../lib/export-postpaid-invoice"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const tokensApi = () => (orpcClient as any).tokens
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const authProfileApi = () => (orpcClient as any).authProfile

export const LAST_TOKEN_PURCHASE_INTENT_KEY = "qlegal:token-purchase:last-intent-id"

function invalidateTokenRelatedQueries(queryClient: ReturnType<typeof useQueryClient>) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: ["tokens"] }),
		queryClient.invalidateQueries({
			predicate: query => {
				const key = JSON.stringify(query.queryKey)
				return (
					key.includes("getBookingQuotePaymentStatus") ||
					key.includes("getMeetingPaymentStatus") ||
					key.includes("appointment.get") ||
					key.includes("appointment.list") ||
					key.includes("documentReviewRequest.list")
				)
			},
		}),
	])
}

export function tokenPurchaseStatusQueryKey(paymentIntentId: string): unknown[] {
	return ["tokens", "purchase", paymentIntentId]
}

/** Gateway id from AltPayNet return URL or sessionStorage (checkout link). */
export function resolveTlpeTransactionIdForTokenPurchase(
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

function tokenPurchaseStatusRequest(paymentIntentId: string, opts?: { forceSync?: boolean }) {
	const tlpeTransactionId = resolveTlpeTransactionIdForTokenPurchase(paymentIntentId)
	/**
	 * Only force remote sync when explicitly requested (AltPayNet return).
	 * Having a stored gateway id must not bypass throttle — that caused TLPE /sync storms.
	 */
	return {
		paymentIntentId,
		...(opts?.forceSync ? { syncFromRemote: true as const } : {}),
		...(tlpeTransactionId ? { tlpeTransactionId } : {}),
	}
}

function isTerminalTokenPurchaseStatus(status: TokenPurchaseStatus | undefined): boolean {
	if (!status) return false
	if (status.paid || status.status === "succeeded") return true
	return status.status === "failed" || status.status === "cancelled" || status.status === "refunded"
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
	availableTokens: number,
	tokenDebt?: number,
	postpaid?: TokenPostpaidState
) {
	queryClient.setQueryData(["tokens"], (prev: TokenBalance | undefined) =>
		prev
			? {
					...prev,
					availableTokens,
					...(typeof tokenDebt === "number" ? { tokenDebt } : {}),
					...(typeof tokenDebt === "number" && tokenDebt === 0 ? { outstandingDebts: [] } : {}),
					...(postpaid ? { postpaid } : {}),
				}
			: {
					availableTokens,
					tokenDebt: typeof tokenDebt === "number" ? tokenDebt : 0,
					fromCancellationTokens: 0,
					outstandingDebts: [],
					recentLedger: [],
					...(postpaid ? { postpaid } : {}),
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
		tokenDebt: "tokenDebt" in data ? data.tokenDebt : undefined,
		billerooInvoiceReference:
			"billerooInvoiceReference" in data ? data.billerooInvoiceReference : undefined,
		billerooPaymentEmail: "billerooPaymentEmail" in data ? data.billerooPaymentEmail : undefined,
		externalPayment: data.externalPayment,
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

export function useApplyTokenCreditToQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			tokensApi().applyToQuote({ appointmentId }) as Promise<{
				appliedTokens: number
				appliedPhp: number
				remainingDuePhp: number
				availableTokens: number
				fromCancellationTokens: number
				fullyCovered: boolean
				appointmentId: string
				appointmentStatus?: string
			}>,
		onSuccess: async () => {
			await invalidateTokenRelatedQueries(queryClient)
		},
	})
}

export function useRemoveTokenCreditFromQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			tokensApi().removeFromQuote({ appointmentId }) as Promise<{
				restoredTokens: number
				restoredPhp: number
				availableTokens: number
				fromCancellationTokens: number
				amountDuePhp: number
				appointmentId: string
			}>,
		onSuccess: async () => {
			await invalidateTokenRelatedQueries(queryClient)
		},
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
			const data = query.state.data as TokenPurchaseStatus | undefined
			if (!data || isTerminalTokenPurchaseStatus(data)) return false
			/** Bank transfers wait on a super admin; `tokens:balance-updated` refreshes them. */
			if (data.externalPayment) return false
			/** After AltPayNet return, poll a bit faster — remote sync is still throttled server-side. */
			if (resolveTlpeTransactionIdForTokenPurchase(id)) return 4_000
			return unpaidTlpePaymentPollMs(data)
		},
		queryFn: async () =>
			tokensApi().getPurchaseStatus(tokenPurchaseStatusRequest(id)) as Promise<TokenPurchaseStatus>,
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
			params.get("paymentIntentId")?.trim() || readStoredLastTokenPurchaseIntentId() || ""
		if (!intentId) {
			await queryClient.invalidateQueries({ queryKey: ["tokens"] })
			return
		}

		storeLastTokenPurchaseIntentId(intentId)
		handlersRef.current?.onIntent?.(intentId)

		const returnGatewayId = readTlpeTransactionIdFromReturnUrl(window.location.search)
		if (returnGatewayId) {
			/** Persist before return params are stripped so polling still has a sync hint. */
			storeTlpeGatewayTransactionId(intentId, returnGatewayId)
		}

		try {
			/**
			 * Return window: force remote sync sparingly (server cooldown ~20s).
			 * Frequent polls refresh DB status only — webhook / background sync credit paid intents.
			 */
			let data: TokenPurchaseStatus | null = null
			const deadline = Date.now() + 45_000
			let attempt = 0
			let lastForceAt = 0
			while (Date.now() < deadline) {
				const forceSync = attempt === 0 || Date.now() - lastForceAt >= 22_000
				if (forceSync) lastForceAt = Date.now()
				data = (await tokensApi().getPurchaseStatus(
					tokenPurchaseStatusRequest(intentId, { forceSync })
				)) as TokenPurchaseStatus
				patchTokenPurchaseStatusCache(queryClient, intentId, data)
				if (typeof data.availableTokens === "number") {
					patchTokenBalanceCache(queryClient, data.availableTokens, data.tokenDebt)
				}
				if (data.paid) {
					handlersRef.current?.onPaid?.(data)
					break
				}
				if (isTerminalTokenPurchaseStatus(data)) {
					clearStoredLastTokenPurchaseIntentId()
					break
				}
				attempt += 1
				await new Promise(r => setTimeout(r, 3_000))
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

export function useCreateTokenPurchaseMutation(
	amountPhp: number | null,
	opts?: { acknowledgedSupplement?: true }
) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { paymentOptionCode?: string }) => {
			if (amountPhp === null || amountPhp <= 0) {
				throw new Error("Enter a valid token purchase amount first")
			}
			return tokensApi().purchase({
				amountPhp,
				...(input?.paymentOptionCode ? { paymentOptionCode: input.paymentOptionCode } : {}),
				...(opts?.acknowledgedSupplement ? { acknowledgedSupplement: true as const } : {}),
			}) as Promise<CreateTokenPurchaseResult>
		},
		onSuccess: async result => {
			storeLastTokenPurchaseIntentId(result.paymentIntentId)
			storeTlpeCheckoutTransactionId(result.paymentIntentId, result.checkoutUrl)
			patchTokenPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: tokenPurchaseStatusQueryKey(result.paymentIntentId),
				}),
				...(opts?.acknowledgedSupplement
					? [
							queryClient.invalidateQueries({
								queryKey: authProfileApi().me.queryOptions().queryKey,
							}),
						]
					: []),
				...(result.status === "succeeded"
					? [queryClient.invalidateQueries({ queryKey: ["tokens"] })]
					: []),
			])
		},
	})
}

export const POSTPAID_QUERY_KEY = ["tokens", "postpaid"] as const

export function useStartPostpaidBankTransferMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (statementId: string) =>
			tokensApi().startPostpaidBankTransfer({ statementId }) as Promise<TokenPurchaseStatus>,
		onSuccess: async result => {
			patchTokenPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await queryClient.invalidateQueries({ queryKey: ["tokens"] })
		},
	})
}

export function usePostpaidSummaryQuery(enabled = true) {
	return useQuery({
		queryKey: [...POSTPAID_QUERY_KEY, "summary"],
		enabled,
		staleTime: 30_000,
		queryFn: async () => tokensApi().getPostpaidSummary() as Promise<PostpaidSummary>,
	})
}

export function usePostpaidStatementsQuery(enabled = true, limit = 12, offset = 0) {
	return useQuery({
		queryKey: [...POSTPAID_QUERY_KEY, "statements", limit, offset],
		enabled,
		staleTime: 30_000,
		queryFn: async () =>
			tokensApi().listPostpaidStatements({
				limit,
				offset,
			}) as Promise<ListPostpaidStatementsResult>,
	})
}

/** Accounting/admin: monthly periods for a target ENP personal wallet. */
export function useAdminEnpPostpaidPeriodsQuery(enpUserId: string | null, limit = 24) {
	const userId = enpUserId?.trim() || null
	return useQuery({
		queryKey: [...POSTPAID_QUERY_KEY, "admin-enp-periods", userId, limit],
		enabled: Boolean(userId),
		staleTime: 30_000,
		queryFn: async () =>
			tokensApi().adminListEnpPostpaidPeriods({
				userId,
				limit,
				offset: 0,
			}) as Promise<ListPostpaidStatementsResult>,
	})
}

/** Itemized usage; omit both ids for the current open month. */
export function usePostpaidUsageQuery(
	selection: { statementId?: string | null; periodKey?: string | null },
	limit = 25,
	enabled = true
) {
	const statementId = selection.statementId?.trim() || null
	const periodKey = !statementId ? selection.periodKey?.trim() || null : null
	return useInfiniteQuery({
		queryKey: [...POSTPAID_QUERY_KEY, "usage", statementId, periodKey, limit],
		enabled,
		initialPageParam: null as string | null,
		queryFn: async ({ pageParam }) =>
			tokensApi().listPostpaidUsage({
				limit,
				...(statementId ? { statementId } : {}),
				...(periodKey ? { periodKey } : {}),
				...(pageParam ? { cursor: pageParam } : {}),
			}) as Promise<ListPostpaidUsageResult>,
		getNextPageParam: lastPage => lastPage.nextCursor,
	})
}

/** Accounting/admin: itemized usage for a target ENP. */
export function useAdminEnpPostpaidUsageQuery(
	enpUserId: string | null,
	selection: {
		statementId?: string | null
		periodKey?: string | null
		billingScope?: "personal" | "firm" | null
	},
	limit = 25
) {
	const userId = enpUserId?.trim() || null
	const statementId = selection.statementId?.trim() || null
	const periodKey = !statementId ? selection.periodKey?.trim() || null : null
	const billingScope = selection.billingScope === "firm" ? "firm" : "personal"
	return useInfiniteQuery({
		queryKey: [
			...POSTPAID_QUERY_KEY,
			"admin-enp-usage",
			userId,
			statementId,
			periodKey,
			billingScope,
			limit,
		],
		enabled: Boolean(userId),
		initialPageParam: null as string | null,
		queryFn: async ({ pageParam }) =>
			tokensApi().adminListEnpPostpaidUsage({
				userId,
				limit,
				billingScope,
				...(statementId ? { statementId } : {}),
				...(periodKey ? { periodKey } : {}),
				...(pageParam ? { cursor: pageParam } : {}),
			}) as Promise<ListPostpaidUsageResult>,
		getNextPageParam: lastPage => lastPage.nextCursor,
	})
}

export async function fetchPostpaidStatementCsv(
	statementId: string
): Promise<PostpaidInvoicePreview> {
	const result = (await tokensApi().exportPostpaidStatement({ statementId })) as {
		filename: string
		csv: string
	}
	return buildPostpaidInvoiceCsvPreview(result.filename, result.csv)
}

export async function fetchPostpaidStatementPdf(
	statementId: string
): Promise<PostpaidInvoicePreview> {
	const result = (await tokensApi().exportPostpaidStatementPdf({ statementId })) as {
		filename: string
		pdfBase64: string
	}
	return buildPostpaidInvoicePdfPreview(result.filename, result.pdfBase64)
}

export async function fetchAdminEnpPostpaidStatementCsv(
	enpUserId: string,
	statementId: string
): Promise<PostpaidInvoicePreview> {
	const result = (await tokensApi().adminExportEnpPostpaidStatement({
		userId: enpUserId,
		statementId,
	})) as { filename: string; csv: string }
	return buildPostpaidInvoiceCsvPreview(result.filename, result.csv)
}

export async function fetchAdminEnpPostpaidStatementPdf(
	enpUserId: string,
	statementId: string
): Promise<PostpaidInvoicePreview> {
	const result = (await tokensApi().adminExportEnpPostpaidStatementPdf({
		userId: enpUserId,
		statementId,
	})) as { filename: string; pdfBase64: string }
	return buildPostpaidInvoicePdfPreview(result.filename, result.pdfBase64)
}

const POSTPAID_EVENTS = [
	"postpaid:statement-issued",
	"postpaid:statement-reminder",
	"postpaid:suspended",
	"postpaid:statement-settled",
	"postpaid:limit-warning",
	"postpaid:reload-decided",
	"postpaid:waive-decided",
] as const

/** Refresh balance + postpaid views when a statement changes server-side. */
export function usePostpaidRealtimeSync(enabled = true) {
	const queryClient = useQueryClient()
	React.useEffect(() => {
		if (!enabled) return
		const unsubscribers = POSTPAID_EVENTS.map(event =>
			subscribeQlegalEvent(event, () => {
				void queryClient.invalidateQueries({ queryKey: ["tokens"] })
			})
		)
		unsubscribers.push(
			subscribeQlegalEvent("postpaid:limit-warning", payload => {
				toast.warning("You're close to your postpaid Qredit limit", {
					description: `${payload.remainingTokens} of ${payload.creditLimitTokens} Qredits left. Request a reload or pay your statement to avoid interruptions.`,
				})
			}),
			subscribeQlegalEvent("postpaid:reload-decided", ({ request }) => {
				if (request.status === "approved") {
					toast.success("Postpaid reload approved", {
						description: `${request.approvedTokens ?? request.requestedTokens} Qredits were added to your postpaid limit.`,
					})
				} else if (request.status === "rejected") {
					toast.error("Postpaid reload not approved", {
						description: request.rejectedReason ?? undefined,
					})
				}
			}),
			subscribeQlegalEvent("postpaid:waive-decided", ({ request }) => {
				if (request.status === "approved") {
					toast.success("Qredit waive approved", {
						description: `${request.requestedTokens} postpaid Qredits were removed from your bill.`,
					})
				} else if (request.status === "rejected") {
					toast.error("Qredit waive not approved", {
						description: request.rejectedReason ?? undefined,
					})
				}
			})
		)
		return () => {
			for (const unsubscribe of unsubscribers) unsubscribe()
		}
	}, [enabled, queryClient])
}

export function useCreatePostpaidReloadRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (requestedTokens: number) =>
			tokensApi().createPostpaidReloadRequest({
				requestedTokens,
			}) as Promise<PostpaidReloadRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: POSTPAID_QUERY_KEY }),
	})
}

export function useCancelPostpaidReloadRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (requestId: string) =>
			tokensApi().cancelPostpaidReloadRequest({ requestId }) as Promise<PostpaidReloadRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: POSTPAID_QUERY_KEY }),
	})
}

export function useCreatePostpaidWaiveRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			ledgerEntryId: string
			reason: string
			enpRefundedClient?: boolean
			refundProofFileObjectId?: string
		}) => tokensApi().createPostpaidWaiveRequest(input) as Promise<PostpaidWaiveRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: POSTPAID_QUERY_KEY }),
	})
}

export function useCancelPostpaidWaiveRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (requestId: string) =>
			tokensApi().cancelPostpaidWaiveRequest({ requestId }) as Promise<PostpaidWaiveRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: POSTPAID_QUERY_KEY }),
	})
}

export const OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY = ["tokens", "external-purchase", "open"]

/** The ENP's unfinished bank-transfer purchase, so the Buy Qredits dialog can resume it. */
export function useOpenExternalTokenPurchaseQuery(enabled = true) {
	return useQuery({
		queryKey: OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY,
		enabled,
		staleTime: 0,
		queryFn: async () =>
			tokensApi().getOpenExternalPurchase() as Promise<OpenExternalTokenPurchase>,
	})
}

function invalidateExternalPurchase(
	queryClient: ReturnType<typeof useQueryClient>,
	paymentIntentId: string
) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY }),
		queryClient.invalidateQueries({ queryKey: tokenPurchaseStatusQueryKey(paymentIntentId) }),
	])
}

export function useCreateExternalTokenPurchaseMutation(opts?: { acknowledgedSupplement?: true }) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (amountPhp: number) =>
			tokensApi().purchase({
				amountPhp,
				channel: "external",
				...(opts?.acknowledgedSupplement ? { acknowledgedSupplement: true as const } : {}),
			}) as Promise<CreateTokenPurchaseResult>,
		onSuccess: async result => {
			patchTokenPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY }),
				...(opts?.acknowledgedSupplement
					? [
							queryClient.invalidateQueries({
								queryKey: authProfileApi().me.queryOptions().queryKey,
							}),
						]
					: []),
			])
		},
	})
}

export function useSubmitExternalTokenPurchaseProofMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			paymentIntentId: string
			proofFileObjectId: string
			referenceNo: string
		}) => tokensApi().submitExternalPurchaseProof(input) as Promise<TokenPurchaseStatus>,
		onSuccess: async result => {
			patchTokenPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await invalidateExternalPurchase(queryClient, result.paymentIntentId)
		},
	})
}

export function useCancelExternalTokenPurchaseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			tokensApi().cancelExternalPurchase({ paymentIntentId }) as Promise<TokenPurchaseStatus>,
		onSuccess: async result => {
			patchTokenPurchaseStatusCache(queryClient, result.paymentIntentId, result)
			await invalidateExternalPurchase(queryClient, result.paymentIntentId)
		},
	})
}

export function useExternalTokenPurchaseProofUrlMutation() {
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			tokensApi().getExternalPurchaseProofUrl({
				paymentIntentId,
			}) as Promise<ExternalTokenPurchaseProofUrl>,
	})
}

export function adminExternalTokenPurchasesQueryKey(
	status: AdminExternalTokenPurchaseFilter,
	page: number
): unknown[] {
	return ["tokens", "admin", "external-purchases", status, page]
}

export function useAdminExternalTokenPurchasesQuery(
	status: AdminExternalTokenPurchaseFilter,
	page: number
) {
	return useQuery({
		queryKey: adminExternalTokenPurchasesQueryKey(status, page),
		refetchInterval: 30_000,
		queryFn: async () =>
			tokensApi().adminListExternalPurchases({
				status,
				page,
			}) as Promise<AdminListExternalTokenPurchasesResult>,
	})
}

function invalidateAdminExternalPurchases(queryClient: ReturnType<typeof useQueryClient>) {
	return queryClient.invalidateQueries({ queryKey: ["tokens", "admin", "external-purchases"] })
}

export function useAdminConfirmExternalTokenPurchaseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { paymentIntentId: string; amountReceivedPhp?: number }) =>
			tokensApi().adminConfirmExternalPurchase(input) as Promise<AdminExternalTokenPurchase>,
		onSuccess: async () => {
			await invalidateAdminExternalPurchases(queryClient)
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["tokens", "postpaid"] }),
				queryClient.invalidateQueries({ queryKey: ["tokens", "balance"] }),
			])
		},
	})
}

export function useAdminRejectExternalTokenPurchaseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { paymentIntentId: string; reason: string }) =>
			tokensApi().adminRejectExternalPurchase(input) as Promise<AdminExternalTokenPurchase>,
		onSuccess: async () => {
			await invalidateAdminExternalPurchases(queryClient)
		},
	})
}
