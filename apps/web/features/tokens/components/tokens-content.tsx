"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	TOKEN_SIGNUP_BONUS,
	type TokenPurchaseStatus,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useTlpeSavedCardsQuery } from "@/features/tlpe-saved-cards/api/tlpe-saved-cards.hooks"
import { SavedCardPaymentPicker } from "@/features/tlpe-saved-cards/components/saved-cards-manager"
import { useAutoSavedCardCharge } from "@/features/tlpe-saved-cards/hooks/use-auto-saved-card-charge"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	clearStoredTlpeCheckoutTransactionId,
	readStoredTlpeCheckoutTransactionId,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isVisaClickToPayBrand } from "@/features/payments/lib/visa-click-to-pay-brand"
import {
	useCreateEnpGrantRequestMutation,
	useMyEnpGrantRequestsQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"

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
import { TOKEN_PURCHASE_COMING_SOON_MESSAGE } from "../lib/token-purchase-gate"
import { TokenCoinMark } from "./token-coin-mark"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

function tokensFromPhp(amountPhp: number): number {
	return Math.floor(amountPhp / TOKEN_PHP_PER_TOKEN)
}

/** Fixed whole-PHP packs (₱50 = 1 token). No free-form / decimal amounts. */
const TOKEN_PURCHASE_PRESETS_PHP: number[] = [
	50, 100, 150, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000,
]

const DEFAULT_PURCHASE_PHP = 500

function purchasePresetOptions(selectedPhp: number | null): number[] {
	const base = TOKEN_PURCHASE_PRESETS_PHP.filter(
		n => n >= TOKEN_PURCHASE_MIN_PHP && n <= TOKEN_PURCHASE_MAX_PHP && n % TOKEN_PHP_PER_TOKEN === 0
	)
	if (
		selectedPhp !== null &&
		selectedPhp >= TOKEN_PURCHASE_MIN_PHP &&
		selectedPhp <= TOKEN_PURCHASE_MAX_PHP &&
		selectedPhp % TOKEN_PHP_PER_TOKEN === 0 &&
		!base.includes(selectedPhp)
	) {
		return [...base, selectedPhp].toSorted((a, b) => a - b)
	}
	return base
}

type TokensContentVariant = "full" | "summary"

/** Profile tokens: balance + Buy Tokens button; payment happens in a dialog. ENP-only. */
export function TokensContent({
	className,
	variant = "full",
}: {
	role: "enp"
	variant?: TokensContentVariant
	className?: string
}) {
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const tokenPurchaseDisabled = profileQ.data?.tokenPurchaseModuleEnabled !== true
	const grantFromSubOrg = profileQ.data?.tokenGrantFromSubOrg === true
	const myGrantsQ = useMyEnpGrantRequestsQuery(grantFromSubOrg)
	const createGrantM = useCreateEnpGrantRequestMutation()
	const [grantOpen, setGrantOpen] = React.useState(false)
	const [grantTokens, setGrantTokens] = React.useState("10")
	const searchParams = useSearchParams()
	const returnPaymentIntentId = searchParams.get("paymentIntentId")?.trim() || ""
	const isPaymentReturn =
		searchParams.get("payment") === "return" ||
		Boolean(returnPaymentIntentId) ||
		Boolean(searchParams.get("transaction_id")?.trim() || searchParams.get("transactionId")?.trim())
	const focusTokens = searchParams.get("focus") === "tokens"

	const balanceQ = useTokenBalanceQuery()
	const [buyOpen, setBuyOpen] = React.useState(false)
	const [amountPhp, setAmountPhp] = React.useState<number>(DEFAULT_PURCHASE_PHP)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const [selectedSavedCardId, setSelectedSavedCardId] = React.useState("")
	const usingSavedCard = Boolean(selectedSavedCardId)
	const [pendingIntentId, setPendingIntentId] = React.useState<string | null>(() =>
		typeof window !== "undefined" ? readStoredLastTokenPurchaseIntentId() : null
	)
	/** True after AltPayNet redirects back — poll until paid; do not create a new checkout. */
	const [confirmingReturn, setConfirmingReturn] = React.useState(() =>
		typeof window !== "undefined"
			? Boolean(
					new URLSearchParams(window.location.search).get("payment") === "return" ||
					new URLSearchParams(window.location.search).get("paymentIntentId")?.trim() ||
					new URLSearchParams(window.location.search).get("transaction_id")?.trim()
				)
			: false
	)

	const prevLockedAmountRef = React.useRef<string>("")
	const amountHydratedFromStatusRef = React.useRef(false)
	const paidHandledRef = React.useRef(false)

	const amountValid =
		amountPhp >= TOKEN_PURCHASE_MIN_PHP &&
		amountPhp <= TOKEN_PURCHASE_MAX_PHP &&
		amountPhp % TOKEN_PHP_PER_TOKEN === 0

	const lockedAmountKey = amountValid ? String(amountPhp) : ""
	const createPayment = useCreateTokenPurchaseMutation(amountValid ? amountPhp : null)
	const presetOptions = purchasePresetOptions(amountPhp)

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
				patchTokenBalanceCache(queryClient, status.availableTokens, status.tokenDebt)
			}
			setConfirmingReturn(false)
			toast.success(
				typeof status.availableTokens === "number"
					? `${formatTokens(status.tokensToCredit)} tokens credited · balance ${formatTokens(status.availableTokens)}`
					: `${formatTokens(status.tokensToCredit)} tokens credited`
			)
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
		if (!focusTokens) return
		if (grantFromSubOrg) {
			const hasPending = myGrantsQ.data?.items.some(item => item.status === "pending")
			if (!hasPending) setGrantOpen(true)
			return
		}
		if (!tokenPurchaseDisabled) setBuyOpen(true)
	}, [focusTokens, tokenPurchaseDisabled, grantFromSubOrg, myGrantsQ.data])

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
		setSelectedSavedCardId("")
		paidHandledRef.current = false
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: amount-change reset only
	}, [buyOpen, lockedAmountKey, confirmingReturn])

	const brandsQ = useTokenPaymentBrandsQuery(buyOpen && amountValid)
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])

	React.useEffect(() => {
		if (!brands.length || usingSavedCard) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands, usingSavedCard])

	const savedCardsQ = useTlpeSavedCardsQuery(buyOpen && amountValid)
	const savedCards = React.useMemo(
		() => (savedCardsQ.data?.cards ?? []).filter((c: { status: string }) => c.status === "active"),
		[savedCardsQ.data?.cards]
	)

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
		const n = Math.floor(status.amountPhp)
		if (Number.isFinite(n) && n > 0) setAmountPhp(n)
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
		enabled: !usingSavedCard && (autoCheckoutEnabled),
		selectedBrandLabel,
		paymentStatus: paymentStatusForLink,
		createPayment,
	})

	const savedChargeStarted =
		usingSavedCard &&
		Boolean(activeIntentId) &&
		(statusQ.data?.status === "processing" || statusQ.data?.status === "succeeded") &&
		!statusQ.data?.checkoutUrl?.trim()

	const { preparing: preparingSavedCharge, chargeError: savedChargeError } = useAutoSavedCardCharge({
		enabled: buyOpen && amountValid && usingSavedCard && !confirmingReturn,
		savedCardId: selectedSavedCardId,
		paid: Boolean(statusQ.data?.paid),
		chargeAlreadyStarted: savedChargeStarted,
		createPayment,
	})


	const storageKey = activeIntentId || `token-amount-${lockedAmountKey}`
	React.useEffect(() => {
		/** Never overwrite the AltPayNet return gateway id with a checkout-URL extract. */
		if (!buyOpen || paid || !amountValid || confirmingReturn) return
		if (activeIntentId && readStoredTlpeCheckoutTransactionId(activeIntentId)) return
		storeTlpeCheckoutTransactionId(
			storageKey,
			paymentUrl || paymentStatusForLink?.checkoutUrl || null
		)
	}, [
		activeIntentId,
		amountValid,
		buyOpen,
		confirmingReturn,
		paid,
		paymentUrl,
		paymentStatusForLink?.checkoutUrl,
		storageKey,
	])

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
				patchTokenBalanceCache(queryClient, payload.availableTokens, payload.tokenDebt)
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
		clearStoredLastTokenPurchaseIntentId()
		if (typeof status?.availableTokens === "number") {
			patchTokenBalanceCache(queryClient, status.availableTokens, status.tokenDebt)
		}
		void queryClient.invalidateQueries({ queryKey: ["tokens"] })
		if (activeIntentId) {
			void queryClient.invalidateQueries({
				queryKey: tokenPurchaseStatusQueryKey(activeIntentId),
			})
		}
		void balanceQ.refetch()
	}, [activeIntentId, balanceQ, paid, queryClient, status?.availableTokens, status?.tokenDebt])

	function resetPurchaseState() {
		createPayment.reset()
		amountHydratedFromStatusRef.current = false
		paidHandledRef.current = false
		clearStoredLastTokenPurchaseIntentId()
		setConfirmingReturn(false)
		setPendingIntentId(null)
		setSelectedBrandLabel("")
		setAmountPhp(DEFAULT_PURCHASE_PHP)
		prevLockedAmountRef.current = String(DEFAULT_PURCHASE_PHP)
	}

	function openBuyDialog() {
		if (tokenPurchaseDisabled) {
			toast.message("Coming soon", { description: TOKEN_PURCHASE_COMING_SOON_MESSAGE })
			return
		}
		setBuyOpen(true)
	}

	function handleBuyOpenChange(open: boolean) {
		if (open && tokenPurchaseDisabled && !confirmingReturn) {
			toast.message("Coming soon", { description: TOKEN_PURCHASE_COMING_SOON_MESSAGE })
			return
		}
		setBuyOpen(open)
		if (!open) {
			void balanceQ.refetch()
			if (paid) resetPurchaseState()
		}
	}

	const availableTokens = balanceQ.data?.availableTokens ?? 0
	const tokenDebt = balanceQ.data?.tokenDebt ?? 0
	const fromCancellationTokens = balanceQ.data?.fromCancellationTokens ?? 0
	const outstandingDebts = balanceQ.data?.outstandingDebts ?? []
	const pendingGrant = myGrantsQ.data?.items.find(item => item.status === "pending")
	const recentGrants = myGrantsQ.data?.items.slice(0, 8) ?? []
	const brandsErrorMessage = brandsQ.isError
		? getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")
		: null
	const balanceErrorMessage = balanceQ.isError
		? getOrpcMutationErrorMessage(balanceQ.error, "Could not load token balance.")
		: null
	const isSummary = variant === "summary"

	return (
		<div
			id="profile-tokens"
			className={cn("scroll-mt-24", isSummary ? "space-y-3" : "space-y-6", className)}
		>
			<section
				className={cn(
					"space-y-4",
					isSummary && "border-border/80 bg-card rounded-lg border p-4 shadow-sm"
				)}
			>
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
					<div className={cn("flex min-w-0 items-center gap-4 sm:gap-5", isSummary && "sm:gap-4")}>
						<TokenCoinMark className={isSummary ? "size-10" : undefined} />
						<div className="min-w-0">
							<div className="flex items-center gap-1.5">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									Available tokens
								</p>
								<Popover>
									<PopoverTrigger
										aria-label="How tokens work"
										className="text-muted-foreground hover:text-foreground inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors"
									>
										<HugeiconsIcon
											icon={InformationCircleIcon}
											strokeWidth={2}
											className="size-4"
										/>
									</PopoverTrigger>
									<PopoverContent
										align="start"
										side="bottom"
										className="w-[min(22rem,calc(100vw-2rem))] p-3"
									>
										<p className="mb-2 text-sm font-medium">How tokens work</p>
										<ul className="text-muted-foreground list-disc space-y-1.5 pl-4 text-xs leading-relaxed">
											<li>
												New accounts start with{" "}
												<span className="text-foreground font-medium">
													{TOKEN_SIGNUP_BONUS} free tokens
												</span>
												.
											</li>
											<li>
												When a session ends, you are charged session tokens for every registered
												participant (client, you, and witnesses):{" "}
												<span className="text-foreground font-medium">1 liveness</span> and{" "}
												<span className="text-foreground font-medium">1 LiveKit</span> each, plus{" "}
												<span className="text-foreground font-medium">
													1 token per notarized document
												</span>
												, and{" "}
												<span className="text-foreground font-medium">
													1 KYC token per completed appointment
												</span>
												.
											</li>
											<li>
												Shortfall becomes <span className="text-foreground font-medium">debt</span>{" "}
												and must be cleared (
												{grantFromSubOrg
													? "via a grant from your sub-organization admin"
													: "via purchase"}
												) before starting another session.
											</li>
											<li>
												1 token also applies if you run{" "}
												<span className="text-foreground font-medium">
													identity verification (KYC)
												</span>{" "}
												on this wallet (Profile KYC).
											</li>
											<li>
												{grantFromSubOrg
													? "Grants from your sub-organization admin credit your balance; if you have debt, grants repay debt first."
													: `Purchases credit your balance; if you have debt, purchases repay debt first (₱${TOKEN_PHP_PER_TOKEN} = 1 token).`}
											</li>
										</ul>
									</PopoverContent>
								</Popover>
							</div>
							{balanceQ.isPending ? (
								<p className="text-muted-foreground mt-1 text-lg font-medium">Loading balance…</p>
							) : balanceQ.isError ? (
								<p className="text-destructive mt-1 text-sm" role="alert">
									{balanceErrorMessage}
								</p>
							) : (
								<>
									<p
										className={cn(
											"font-poppins text-foreground mt-1 font-bold tracking-tight tabular-nums",
											isSummary ? "text-2xl" : "text-3xl sm:text-4xl"
										)}
									>
										{formatTokens(availableTokens)}
									</p>
									{fromCancellationTokens > 0 ? (
										<p className="text-muted-foreground mt-1 text-sm">
											{formatTokens(fromCancellationTokens)} from cancelled bookings
										</p>
									) : null}
								</>
							)}
						</div>
					</div>
					{grantFromSubOrg ? null : tokenPurchaseDisabled ? (
						<TooltipProvider delay={200}>
							<Tooltip>
								<TooltipTrigger
									render={
										<Button
											type="button"
											disabled
											className={cn(
												"shrink-0 cursor-not-allowed self-start opacity-60",
												isSummary ? "w-full sm:w-auto sm:self-center" : "sm:self-center"
											)}
										>
											Buy Tokens
										</Button>
									}
								/>
								<TooltipContent
									side="bottom"
									align="end"
									className="max-w-64 flex-col items-start gap-1 p-3"
								>
									<p className="font-semibold">Coming soon</p>
									<p className="text-background/80 leading-relaxed">
										{TOKEN_PURCHASE_COMING_SOON_MESSAGE}
									</p>
								</TooltipContent>
							</Tooltip>
						</TooltipProvider>
					) : (
						<Button
							type="button"
							onClick={openBuyDialog}
							className={cn(
								"shrink-0 self-start",
								isSummary ? "w-full sm:w-auto sm:self-center" : "sm:self-center"
							)}
						>
							Buy Tokens
						</Button>
					)}
				</div>

				{tokenDebt > 0 && !isSummary ? (
					<div className="space-y-2 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
						<p className="text-sm font-medium text-amber-900 dark:text-amber-100">
							Outstanding debt: {formatTokens(tokenDebt)} token
							{tokenDebt === 1 ? "" : "s"}
						</p>
						<p className="text-muted-foreground text-xs">
							{grantFromSubOrg
								? "Grants from your admin repay the oldest charges first."
								: "Purchases repay the oldest charges first."}
						</p>
						{outstandingDebts.length > 0 ? (
							<ul className="space-y-1.5 text-sm">
								{outstandingDebts.map(debt => (
									<li
										key={debt.ledgerId}
										className="flex items-start justify-between gap-3 text-amber-950 dark:text-amber-50"
									>
										<span className="min-w-0">
											<span className="font-medium">{debt.label}</span>
											{debt.appointmentTitle ? (
												<span className="text-muted-foreground block truncate text-xs">
													{debt.appointmentTitle}
												</span>
											) : null}
											{debt.createdAt ? (
												<span className="text-muted-foreground block text-xs tabular-nums">
													{new Date(debt.createdAt).toLocaleString()}
												</span>
											) : null}
										</span>
										<span className="shrink-0 font-semibold tabular-nums">
											{formatTokens(debt.amountTokens)}
										</span>
									</li>
								))}
							</ul>
						) : null}
					</div>
				) : null}
			</section>

			{grantFromSubOrg && !isSummary ? (
				<section className="space-y-3 rounded-lg border p-4">
					<div>
						<h2 className="text-sm font-semibold">Request tokens from your admin</h2>
						<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
							Firm ENPs receive tokens from the sub-organization inventory. Your admin reviews each
							request.
						</p>
					</div>
					{pendingGrant ? (
						<p className="text-sm">
							Pending request:{" "}
							<span className="font-medium tabular-nums">
								{formatTokens(pendingGrant.requestedTokens)} tokens
							</span>
						</p>
					) : (
						<Button
							type="button"
							onClick={() => {
								setGrantTokens("10")
								setGrantOpen(true)
							}}
						>
							Request tokens
						</Button>
					)}
					{recentGrants.length > 0 ? (
						<ul className="space-y-1.5 text-sm">
							{recentGrants.map(item => (
								<li key={item.id} className="flex items-center justify-between gap-3">
									<span className="tabular-nums">{formatTokens(item.requestedTokens)} tokens</span>
									<span className="text-muted-foreground text-xs capitalize">{item.status}</span>
								</li>
							))}
						</ul>
					) : null}
				</section>
			) : null}

			{!isSummary ? (
				<Dialog
					open={grantOpen}
					onOpenChange={open => {
						setGrantOpen(open)
						if (!open) setGrantTokens("10")
					}}
				>
					<DialogContent className="sm:max-w-md">
						<form
							className="grid gap-4"
							onSubmit={e => {
								e.preventDefault()
								const requestedTokens = Math.floor(Number(grantTokens))
								if (!Number.isFinite(requestedTokens) || requestedTokens <= 0) {
									toast.error("Enter a positive token amount")
									return
								}
								createGrantM.mutate(
									{ requestedTokens },
									{
										onSuccess: () => {
											toast.success("Request sent to your sub-organization admin")
											setGrantTokens("10")
											setGrantOpen(false)
										},
										onError: err => toast.error(getOrpcMutationErrorMessage(err)),
									}
								)
							}}
						>
							<DialogHeader>
								<DialogTitle>Request tokens</DialogTitle>
								<DialogDescription>
									Enter how many tokens you need. Your sub-organization admin will review this
									request.
								</DialogDescription>
							</DialogHeader>
							<div className="space-y-2">
								<Label htmlFor="enp-grant-tokens">Tokens</Label>
								<Input
									id="enp-grant-tokens"
									inputMode="numeric"
									value={grantTokens}
									onChange={e => setGrantTokens(e.target.value)}
								/>
							</div>
							<DialogFooter>
								<Button
									type="button"
									variant="outline"
									onClick={() => setGrantOpen(false)}
									disabled={createGrantM.isPending}
								>
									Cancel
								</Button>
								<Button type="submit" disabled={createGrantM.isPending}>
									{createGrantM.isPending ? "Sending…" : "Send request"}
								</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
			) : null}

			<Dialog open={buyOpen} onOpenChange={handleBuyOpenChange}>
				<DialogContent className="max-h-[min(90vh,40rem)] overflow-y-auto sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Buy Tokens</DialogTitle>
						<DialogDescription>Choose a pack — ₱{TOKEN_PHP_PER_TOKEN} = 1 token.</DialogDescription>
					</DialogHeader>

					<div className="space-y-4">
						<div className="space-y-2">
							<Label id="token-amount-label">Amount</Label>
							<div
								role="group"
								aria-labelledby="token-amount-label"
								className="grid grid-cols-2 gap-2 sm:grid-cols-3"
							>
								{presetOptions.map(preset => {
									const selected = amountPhp === preset
									const tokens = tokensFromPhp(preset)
									return (
										<button
											key={preset}
											type="button"
											disabled={confirmingReturn || paid}
											aria-pressed={selected}
											onClick={() => setAmountPhp(preset)}
											className={cn(
												"rounded-lg border px-3 py-2.5 text-left transition-colors",
												"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
												"disabled:pointer-events-none disabled:opacity-50",
												selected
													? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
													: "hover:bg-muted/50"
											)}
										>
											<p className="text-sm font-semibold tabular-nums">{formatPhp(preset)}</p>
											<p className="text-muted-foreground text-xs tabular-nums">
												{formatTokens(tokens)} token{tokens === 1 ? "" : "s"}
											</p>
										</button>
									)
								})}
							</div>
							{amountValid ? (
								<p className="text-sm font-medium">
									Total due: {formatPhp(amountPhp)} · You get{" "}
									{formatTokens(tokensFromPhp(amountPhp))} tokens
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
											{formatTokens(status?.tokensToCredit ?? tokensFromPhp(amountPhp))} tokens
											credited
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
								) : (
									<div className="space-y-3">
										<SavedCardPaymentPicker
											cards={savedCards}
											selectedId={selectedSavedCardId}
											disabled={preparing || preparingSavedCharge}
											onSelect={id => {
												setSelectedSavedCardId(id)
												setSelectedBrandLabel("")
											}}
										/>
										{brands.length > 0 ? (
											<MeetingPaymentBrandPicker
												key={lockedAmountKey}
												brands={brands}
												selectedLabel={usingSavedCard ? "" : selectedBrandLabel}
												onSelect={label => {
													setSelectedBrandLabel(label)
													setSelectedSavedCardId("")
												}}
												disabled={preparing || preparingSavedCharge}
											/>
										) : null}
									</div>
								)}

								{visaClickToPaySelected ? (
									<p className="text-muted-foreground text-xs leading-relaxed">
										Visa Click to Pay is only available for booking quotes. Choose another payment
										method to buy tokens.
									</p>
								) : null}

								{preparing && !usingSavedCard ? (
									<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
								) : null}

								{(preparingSavedCharge || savedChargeStarted) && !statusQ.data?.paid ? (
									<p className="text-muted-foreground text-center text-xs">
										Charging saved card… confirmation usually arrives within a couple of minutes.
									</p>
								) : null}

								{checkoutError && !usingSavedCard ? (
									<p className="text-destructive text-center text-xs" role="alert">
										{checkoutError}
									</p>
								) : null}

								{savedChargeError && usingSavedCard ? (
									<p className="text-destructive text-center text-xs" role="alert">
										{savedChargeError}
									</p>
								) : null}

								{!visaClickToPaySelected && !usingSavedCard && linkReady && paymentUrl ? (
									<MeetingPaymentLinkDisplay
										paymentUrl={paymentUrl}
										brandLabel={paymentStatusForLink?.selectedPaymentBrand ?? selectedBrandLabel}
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
