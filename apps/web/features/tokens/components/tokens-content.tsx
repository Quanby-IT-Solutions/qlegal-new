"use client"

import * as React from "react"
import { ArrowDown01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { useSearchParams } from "next/navigation"

import {
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	type TokenLedgerEntry,
	type TokenPurchaseStatus,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	clearStoredTlpeCheckoutTransactionId,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import { isVisaClickToPayBrand } from "@/features/payments/lib/visa-click-to-pay-brand"

import {
	clearStoredLastTokenPurchaseIntentId,
	patchTokenBalanceCache,
	readStoredLastTokenPurchaseIntentId,
	storeLastTokenPurchaseIntentId,
	tokenPurchaseStatusQueryKey,
	useCreateTokenPurchaseMutation,
	useTokenBalanceQuery,
	useTokenPaymentBrandsQuery,
	useTokenPurchaseReturnFromAltPayNet,
	useTokenPurchaseStatusQuery,
} from "../api/tokens.hooks"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

function ledgerLabel(entry: TokenLedgerEntry): string {
	if (entry.entryType === "purchase") return "Token purchase"
	return entry.entryType
}

/** Profile tokens: balance + Buy Tokens button; payment happens in a dialog. */
export function TokensContent() {
	const queryClient = useQueryClient()
	const searchParams = useSearchParams()
	const returnPaymentIntentId = searchParams.get("paymentIntentId")?.trim() || ""
	const isPaymentReturn =
		searchParams.get("payment") === "return" ||
		Boolean(returnPaymentIntentId) ||
		Boolean(searchParams.get("transaction_id")?.trim() || searchParams.get("transactionId")?.trim())
	const focusTokens = searchParams.get("focus") === "tokens"

	const balanceQ = useTokenBalanceQuery()
	const [buyOpen, setBuyOpen] = React.useState(false)
	const [amountInput, setAmountInput] = React.useState("100")
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const [pendingIntentId, setPendingIntentId] = React.useState<string | null>(null)
	/** True after AltPayNet redirects back — poll until paid; do not create a new checkout. */
	const [confirmingReturn, setConfirmingReturn] = React.useState(false)

	const prevLockedAmountRef = React.useRef<string>("")
	const amountHydratedFromStatusRef = React.useRef(false)
	const paidHandledRef = React.useRef(false)

	const amountPhp = React.useMemo(() => {
		const n = Number.parseInt(amountInput.replace(/,/g, "").trim(), 10)
		return Number.isFinite(n) ? n : null
	}, [amountInput])

	const amountValid =
		amountPhp !== null &&
		amountPhp >= TOKEN_PURCHASE_MIN_PHP &&
		amountPhp <= TOKEN_PURCHASE_MAX_PHP

	const lockedAmountKey = amountValid ? String(amountPhp) : ""
	const createPayment = useCreateTokenPurchaseMutation(amountValid ? amountPhp : null)

	const trackIntentId = React.useCallback(
		(paymentIntentId: string, opts?: { confirming?: boolean }) => {
			const id = paymentIntentId.trim()
			if (!id) return
			storeLastTokenPurchaseIntentId(id)
			setPendingIntentId(id)
			if (opts?.confirming) {
				setConfirmingReturn(true)
				setBuyOpen(true)
			}
		},
		[]
	)

	useTokenPurchaseReturnFromAltPayNet({
		onIntent: id => trackIntentId(id, { confirming: true }),
		onPaid: status => {
			if (typeof status.availableTokens === "number") {
				patchTokenBalanceCache(queryClient, status.availableTokens)
			}
			setConfirmingReturn(false)
			void balanceQ.refetch()
		},
	})

	React.useEffect(() => {
		if (returnPaymentIntentId) {
			trackIntentId(returnPaymentIntentId, { confirming: true })
			return
		}
		if (!isPaymentReturn) return
		const stored = readStoredLastTokenPurchaseIntentId()
		if (stored) trackIntentId(stored, { confirming: true })
	}, [isPaymentReturn, returnPaymentIntentId, trackIntentId])

	React.useEffect(() => {
		if (focusTokens) setBuyOpen(true)
	}, [focusTokens])

	/** Only reset checkout when the user changes the amount — never when return URL params clear. */
	React.useEffect(() => {
		if (!buyOpen) {
			prevLockedAmountRef.current = lockedAmountKey
			return
		}
		const prev = prevLockedAmountRef.current
		prevLockedAmountRef.current = lockedAmountKey
		if (!lockedAmountKey || !prev || prev === lockedAmountKey) return
		if (confirmingReturn) return
		createPayment.reset()
		setPendingIntentId(null)
		setSelectedBrandLabel("")
		paidHandledRef.current = false
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: amount-change reset only
	}, [buyOpen, lockedAmountKey, confirmingReturn])

	const brandsQ = useTokenPaymentBrandsQuery(buyOpen && amountValid)
	const brands = brandsQ.data?.brands ?? []

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	const activeIntentId = pendingIntentId || returnPaymentIntentId || null

	const statusQ = useTokenPurchaseStatusQuery(activeIntentId, {
		enabled: Boolean(activeIntentId),
	})

	const status = statusQ.data as TokenPurchaseStatus | undefined
	const paid = status?.paid ?? false
	const activeCheckoutBrand = status?.selectedPaymentBrand ?? null
	const hasActiveCheckout = Boolean(status?.checkoutUrl?.trim() || status?.qrCode?.trim())

	React.useEffect(() => {
		if (!status?.amountPhp || amountHydratedFromStatusRef.current) return
		if (!confirmingReturn) return
		amountHydratedFromStatusRef.current = true
		setAmountInput(String(status.amountPhp))
	}, [confirmingReturn, status?.amountPhp])

	const syncedCheckoutBrandRef = React.useRef(false)
	React.useEffect(() => {
		syncedCheckoutBrandRef.current = false
	}, [activeIntentId, lockedAmountKey])

	React.useEffect(() => {
		if (paid || syncedCheckoutBrandRef.current || createPayment.isPending) return
		if (!activeCheckoutBrand || !hasActiveCheckout) return
		syncedCheckoutBrandRef.current = true
		setSelectedBrandLabel(prev => (prev === activeCheckoutBrand ? prev : activeCheckoutBrand))
	}, [activeCheckoutBrand, createPayment.isPending, hasActiveCheckout, paid])

	React.useEffect(() => {
		if (!createPayment.data?.paymentIntentId) return
		trackIntentId(createPayment.data.paymentIntentId)
	}, [createPayment.data?.paymentIntentId, trackIntentId])

	const paymentStatusForLink: TokenPurchaseStatus | undefined =
		status ??
		(createPayment.data
			? {
					paymentIntentId: createPayment.data.paymentIntentId,
					status: createPayment.data.status,
					paid: false,
					amountPhp: createPayment.data.amountPhp,
					tokensToCredit: createPayment.data.tokensToCredit,
					checkoutUrl: createPayment.data.checkoutUrl,
					qrCode: createPayment.data.qrCode,
					selectedPaymentBrand: createPayment.data.selectedPaymentBrand,
				}
			: undefined)

	const selectedBrand = React.useMemo(
		() => brands.find(brand => brand.label === selectedBrandLabel) ?? null,
		[brands, selectedBrandLabel]
	)
	const visaClickToPaySelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	const autoCheckoutEnabled =
		buyOpen &&
		amountValid &&
		!paid &&
		!confirmingReturn &&
		Boolean(brands.length) &&
		!visaClickToPaySelected

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: autoCheckoutEnabled,
		selectedBrandLabel,
		paymentStatus: paymentStatusForLink,
		createPayment,
	})

	const storageKey = activeIntentId || `token-amount-${lockedAmountKey}`
	React.useEffect(() => {
		if (!buyOpen || paid || !amountValid) return
		storeTlpeCheckoutTransactionId(
			storageKey,
			paymentUrl || paymentStatusForLink?.checkoutUrl || null
		)
	}, [amountValid, buyOpen, paid, paymentUrl, paymentStatusForLink?.checkoutUrl, storageKey])

	React.useEffect(() => {
		if (!paid || !activeIntentId) return
		clearStoredTlpeCheckoutTransactionId(activeIntentId)
		clearStoredTlpeCheckoutTransactionId(`token-amount-${lockedAmountKey}`)
	}, [activeIntentId, lockedAmountKey, paid])

	/** Burst refetch on tab focus while unpaid — same as CTC payment panel. */
	useRefetchOnPaymentReturn(
		() => void statusQ.refetch(),
		buyOpen && Boolean(activeIntentId) && !paid
	)

	React.useEffect(() => {
		return subscribeQlegalEvent("tokens:balance-updated", payload => {
			if (typeof payload.availableTokens === "number") {
				patchTokenBalanceCache(queryClient, payload.availableTokens)
			}
			if (payload.paymentIntentId) {
				void queryClient.invalidateQueries({
					queryKey: tokenPurchaseStatusQueryKey(payload.paymentIntentId),
				})
			}
			void balanceQ.refetch()
			if (activeIntentId) void statusQ.refetch()
		})
	}, [activeIntentId, balanceQ, queryClient, statusQ])

	/** Mirror CTC: when paid flips true, invalidate related queries immediately. */
	React.useEffect(() => {
		if (!paid) {
			paidHandledRef.current = false
			return
		}
		if (paidHandledRef.current) return
		paidHandledRef.current = true
		setConfirmingReturn(false)
		if (typeof status?.availableTokens === "number") {
			patchTokenBalanceCache(queryClient, status.availableTokens)
		}
		void queryClient.invalidateQueries({ queryKey: ["tokens"] })
		if (activeIntentId) {
			void queryClient.invalidateQueries({
				queryKey: tokenPurchaseStatusQueryKey(activeIntentId),
			})
		}
		void balanceQ.refetch()
	}, [activeIntentId, balanceQ, paid, queryClient, status?.availableTokens])

	function resetPurchaseState() {
		createPayment.reset()
		amountHydratedFromStatusRef.current = false
		paidHandledRef.current = false
		clearStoredLastTokenPurchaseIntentId()
		setConfirmingReturn(false)
		setPendingIntentId(null)
		setSelectedBrandLabel("")
		setAmountInput("100")
		prevLockedAmountRef.current = "100"
	}

	function openBuyDialog() {
		setBuyOpen(true)
	}

	function handleBuyOpenChange(open: boolean) {
		setBuyOpen(open)
		if (!open) {
			void balanceQ.refetch()
			if (paid) resetPurchaseState()
		}
	}

	const availableTokens = balanceQ.data?.availableTokens ?? 0
	const recentLedger = balanceQ.data?.recentLedger ?? []
	const brandsErrorMessage = brandsQ.isError
		? getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")
		: null

	return (
		<div id="profile-tokens" className="scroll-mt-24 space-y-6">
			<section
				className={cn(
					"overflow-hidden rounded-2xl border",
					"bg-linear-to-br from-emerald-50 via-background to-teal-50/60",
					"dark:from-emerald-950/40 dark:via-background dark:to-teal-950/30"
				)}
			>
				<div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
					<div>
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							Tokens
						</p>
						<p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">
							{balanceQ.isLoading ? "…" : formatTokens(availableTokens)}
						</p>
						<p className="text-muted-foreground mt-1 text-sm">
							Separate from QLegal Wallet (cancel credits). ₱1 = 1 token.
						</p>
					</div>
					<Button type="button" onClick={openBuyDialog}>
						Buy Tokens
					</Button>
				</div>

				<Collapsible className="border-t">
					<CollapsibleTrigger
						className="group hover:bg-muted/40 flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors sm:px-6"
						aria-label="Toggle recent token activity"
					>
						<div className="min-w-0">
							<p className="text-sm font-semibold">Recent activity</p>
							<p className="text-muted-foreground text-xs">
								{recentLedger.length === 0
									? "No token purchases yet"
									: `${recentLedger.length} recent ${recentLedger.length === 1 ? "entry" : "entries"}`}
							</p>
						</div>
						<HugeiconsIcon
							icon={ArrowDown01Icon}
							strokeWidth={2}
							className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-data-panel-open:rotate-180"
						/>
					</CollapsibleTrigger>
					<CollapsibleContent>
						{recentLedger.length === 0 ? (
							<p className="text-muted-foreground border-t px-4 py-3 text-sm sm:px-6">
								No token purchases yet.
							</p>
						) : (
							<ul className="max-h-56 divide-y overflow-y-auto border-t sm:max-h-64">
								{recentLedger.map(entry => (
									<li
										key={entry.id}
										className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6"
									>
										<div className="min-w-0">
											<p className="font-medium">{ledgerLabel(entry)}</p>
											<p className="text-muted-foreground text-xs">
												{new Date(entry.createdAt).toLocaleString()}
											</p>
										</div>
										<p
											className={cn(
												"shrink-0 font-medium tabular-nums",
												entry.amountTokens > 0 ? "text-emerald-700 dark:text-emerald-400" : ""
											)}
										>
											{entry.amountTokens > 0 ? "+" : ""}
											{formatTokens(entry.amountTokens)}
										</p>
									</li>
								))}
							</ul>
						)}
					</CollapsibleContent>
				</Collapsible>
			</section>

			<Dialog open={buyOpen} onOpenChange={handleBuyOpenChange}>
				<DialogContent className="max-h-[min(90vh,40rem)] overflow-y-auto sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Buy Tokens</DialogTitle>
						<DialogDescription>
							Pay with AltPayNet like a booking quote. Minimum {formatPhp(TOKEN_PURCHASE_MIN_PHP)},
							maximum {formatPhp(TOKEN_PURCHASE_MAX_PHP)}. ₱1 = 1 token.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="token-amount">Amount (PHP)</Label>
							<Input
								id="token-amount"
								inputMode="numeric"
								value={amountInput}
								onChange={e => setAmountInput(e.target.value)}
								placeholder="100"
								disabled={confirmingReturn || paid}
								aria-invalid={amountInput.trim() !== "" && !amountValid}
							/>
							{amountValid && amountPhp !== null ? (
								<p className="text-sm font-medium">
									Total due: {formatPhp(amountPhp)} · You get {formatTokens(amountPhp)} tokens
								</p>
							) : amountInput.trim() ? (
								<p className="text-destructive text-sm">
									Enter {formatPhp(TOKEN_PURCHASE_MIN_PHP)}–{formatPhp(TOKEN_PURCHASE_MAX_PHP)}
								</p>
							) : null}
						</div>

						{paid ? (
							<div className="space-y-3">
								<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										strokeWidth={2}
										className="text-emerald-600 dark:text-emerald-400"
									/>
									<AlertTitle className="text-emerald-800 dark:text-emerald-200">
										Payment complete
										{status?.selectedPaymentBrand ? ` · ${status.selectedPaymentBrand}` : ""}
									</AlertTitle>
									<AlertDescription>
										<p className="text-muted-foreground text-left text-xs leading-relaxed">
											{formatTokens(status?.tokensToCredit ?? amountPhp ?? 0)} tokens credited
											{status?.availableTokens !== undefined
												? ` · balance ${formatTokens(status.availableTokens)}`
												: ` · balance ${formatTokens(availableTokens)}`}
											.
										</p>
									</AlertDescription>
								</Alert>
								<div className="flex flex-wrap gap-2">
									<Button type="button" variant="outline" size="sm" onClick={resetPurchaseState}>
										Buy more
									</Button>
									<Button type="button" size="sm" onClick={() => handleBuyOpenChange(false)}>
										Done
									</Button>
								</div>
							</div>
						) : confirmingReturn ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-center text-sm">
									Confirming your AltPayNet payment…
								</p>
								<p className="text-muted-foreground text-center text-xs">
									Your balance will update as soon as payment is verified.
								</p>
							</div>
						) : amountValid ? (
							<div className="space-y-3">
								{brandsQ.isLoading ? (
									<p className="text-muted-foreground text-xs">Loading payment options…</p>
								) : brandsQ.isError ? (
									<p className="text-destructive text-xs" role="alert">
										{brandsErrorMessage}
									</p>
								) : brands.length > 0 ? (
									<MeetingPaymentBrandPicker
										key={lockedAmountKey}
										brands={brands}
										selectedLabel={selectedBrandLabel}
										onSelect={setSelectedBrandLabel}
										disabled={preparing}
									/>
								) : null}

								{visaClickToPaySelected ? (
									<p className="text-muted-foreground text-xs leading-relaxed">
										Visa Click to Pay is only available for booking quotes. Choose another payment
										method to buy tokens.
									</p>
								) : null}

								{preparing ? (
									<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
								) : null}

								{checkoutError ? (
									<p className="text-destructive text-center text-xs" role="alert">
										{checkoutError}
									</p>
								) : null}

								{!visaClickToPaySelected && linkReady && paymentUrl ? (
									<MeetingPaymentLinkDisplay
										paymentUrl={paymentUrl}
										brandLabel={
											paymentStatusForLink?.selectedPaymentBrand ?? selectedBrandLabel
										}
									/>
								) : null}
							</div>
						) : null}
					</div>
				</DialogContent>
			</Dialog>
		</div>
	)
}
