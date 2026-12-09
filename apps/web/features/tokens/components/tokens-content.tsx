"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_DEFAULT_PHP,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	TOKEN_PURCHASE_PRESETS_PHP,
	TOKEN_SIGNUP_BONUS,
	type TokenPurchaseChannel,
	type TokenPurchaseStatus,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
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
import { useAutoSinglePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	clearStoredTlpeCheckoutTransactionId,
	readStoredTlpeCheckoutTransactionId,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { MeetingPaymentLinkDisplay } from "@/features/appointments/components/meeting/meeting-payment-panel"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useCreateEnpGrantRequestMutation,
	useMyEnpGrantRequestsQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"

import {
	clearStoredLastTokenPurchaseIntentId,
	OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY,
	patchTokenBalanceCache,
	readStoredLastTokenPurchaseIntentId,
	storeLastTokenPurchaseIntentId,
	tokenPurchaseStatusQueryKey,
	useCreateExternalTokenPurchaseMutation,
	useCreateTokenPurchaseMutation,
	useOpenExternalTokenPurchaseQuery,
	useTokenBalanceQuery,
	useTokenPurchaseReturnFromAltPayNet,
	useTokenPurchaseStatusQuery,
} from "../api/tokens.hooks"
import { postpaidUsageHref } from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"
import { TOKEN_PURCHASE_COMING_SOON_MESSAGE } from "../lib/token-purchase-gate"
import { ExternalTokenPurchasePanel } from "./external-token-purchase-panel"
import { NotarioBillingInvoicesCard } from "./notario-billing-invoices-card"
import { PostpaidBillingCard } from "./postpaid-billing-card"
import { TokenCoinMark } from "./token-coin-mark"
import { TokenPurchaseSupplementDialog } from "./token-purchase-supplement-dialog"

function formatTokens(n: number): string {
	return n.toLocaleString("en-PH")
}

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

function tokensFromPhp(amountPhp: number): number {
	return Math.floor(amountPhp / TOKEN_PHP_PER_TOKEN)
}

const PAYMENT_CHANNEL_OPTIONS: { value: TokenPurchaseChannel; label: string; hint: string }[] = [
	{ value: "altpaynet", label: "AltPayNet", hint: "Billeroo emails you an invoice" },
	{
		value: "external",
		label: "Bank transfer to Quanby",
		hint: "Landbank, confirmed by Quanby",
	},
]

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

type TokenPurchaseProfile = NonNullable<ReturnType<typeof useAuthProfileMeQuery>["data"]> & {
	requiresTokenPurchaseSupplementAcknowledgement?: boolean
}

/** Profile Qredits: balance + Increase Qredits button; payment happens in a dialog. ENP-only. */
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
	const profile = profileQ.data as TokenPurchaseProfile | undefined
	const tokenPurchaseDisabled = profile?.tokenPurchaseModuleEnabled !== true
	const grantFromSubOrg = profile?.tokenGrantFromSubOrg === true
	const requiresSupplementAck = profile?.requiresTokenPurchaseSupplementAcknowledgement === true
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
	const [supplementOpen, setSupplementOpen] = React.useState(false)
	const [buyOpen, setBuyOpen] = React.useState(false)
	const [supplementAckChecked, setSupplementAckChecked] = React.useState(false)
	const [amountPhp, setAmountPhp] = React.useState<number>(TOKEN_PURCHASE_DEFAULT_PHP)
	/** User must confirm the pack before we call Billeroo purchase-request. */
	const [purchaseConfirmed, setPurchaseConfirmed] = React.useState(false)
	/** Bumps on each Confirm so a retry after error re-runs auto-checkout. */
	const [confirmNonce, setConfirmNonce] = React.useState(0)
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
	const supplementAckReady = !requiresSupplementAck || supplementAckChecked
	const createPayment = useCreateTokenPurchaseMutation(
		amountValid ? amountPhp : null,
		supplementAckReady && requiresSupplementAck ? { acknowledgedSupplement: true } : undefined
	)
	const presetOptions = purchasePresetOptions(amountPhp)

	const altpaynetEnabled = profile?.paymentsModuleEnabled === true
	const paymentChannelOptions = altpaynetEnabled
		? PAYMENT_CHANNEL_OPTIONS
		: PAYMENT_CHANNEL_OPTIONS.filter(option => option.value !== "altpaynet")
	const [channel, setChannel] = React.useState<TokenPurchaseChannel>("altpaynet")
	const [externalIntentId, setExternalIntentId] = React.useState<string | null>(null)
	const openExternalQ = useOpenExternalTokenPurchaseQuery(buyOpen && !tokenPurchaseDisabled)
	const createExternal = useCreateExternalTokenPurchaseMutation(
		supplementAckReady && requiresSupplementAck ? { acknowledgedSupplement: true } : undefined
	)
	const externalStatusQ = useTokenPurchaseStatusQuery(externalIntentId, {
		enabled: buyOpen && Boolean(externalIntentId),
	})
	const externalStatus = externalStatusQ.data as TokenPurchaseStatus | undefined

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
				status.billerooInvoiceReference
					? `${formatQreditsLabel(status.tokensToCredit)} paid · pending approval`
					: typeof status.availableTokens === "number"
						? `${formatQreditsLabel(status.tokensToCredit)} credited · balance ${formatTokens(status.availableTokens)}`
						: `${formatQreditsLabel(status.tokensToCredit)} credited`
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

	const balanceLoaded = balanceQ.data !== undefined
	const postpaidActive = balanceQ.data?.postpaid?.active === true
	/** On postpaid plan (active or paused for overdue) — no Increase Qredits; pay statement instead. */
	const postpaidEnabled = balanceQ.data?.postpaid?.enabled === true

	React.useEffect(() => {
		if (!focusTokens || !balanceLoaded || postpaidEnabled) return
		if (grantFromSubOrg) {
			const hasPending = myGrantsQ.data?.items.some(item => item.status === "pending")
			if (!hasPending) setGrantOpen(true)
			return
		}
		if (tokenPurchaseDisabled) return
		if (requiresSupplementAck && !supplementAckChecked) {
			setSupplementOpen(true)
			return
		}
		setBuyOpen(true)
	}, [
		focusTokens,
		balanceLoaded,
		postpaidEnabled,
		tokenPurchaseDisabled,
		grantFromSubOrg,
		myGrantsQ.data,
		requiresSupplementAck,
		supplementAckChecked,
	])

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
		setPurchaseConfirmed(false)
		setConfirmNonce(0)
		paidHandledRef.current = false
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: amount-change reset only
	}, [buyOpen, lockedAmountKey, confirmingReturn])

	const activeIntentId = pendingIntentId || returnPaymentIntentId || null

	const statusQ = useTokenPurchaseStatusQuery(activeIntentId, {
		enabled: Boolean(activeIntentId),
	})

	const status = statusQ.data as TokenPurchaseStatus | undefined
	const paid = status?.paid ?? false

	React.useEffect(() => {
		if (!status?.amountPhp || amountHydratedFromStatusRef.current) return
		if (!confirmingReturn) return
		amountHydratedFromStatusRef.current = true
		const n = Math.floor(status.amountPhp)
		if (Number.isFinite(n) && n > 0) setAmountPhp(n)
	}, [confirmingReturn, status?.amountPhp])

	React.useEffect(() => {
		if (!createPayment.data?.paymentIntentId) return
		trackIntentId(createPayment.data.paymentIntentId)
	}, [createPayment.data?.paymentIntentId, trackIntentId])

	const paymentStatusForLink: TokenPurchaseStatus | undefined = React.useMemo(() => {
		const fromCreate = createPayment.data
			? {
					paymentIntentId: createPayment.data.paymentIntentId,
					status: createPayment.data.status,
					paid: createPayment.data.status === "succeeded",
					amountPhp: createPayment.data.amountPhp,
					tokensToCredit: createPayment.data.tokensToCredit,
					checkoutUrl: createPayment.data.checkoutUrl,
					qrCode: createPayment.data.qrCode,
					selectedPaymentBrand: createPayment.data.selectedPaymentBrand,
					billerooInvoiceReference: createPayment.data.billerooInvoiceReference,
					billerooPaymentEmail: createPayment.data.billerooPaymentEmail,
				}
			: undefined
		if (!status && !fromCreate) return undefined
		/** Prefer polled status, but keep Billeroo invoice fields from the create response. */
		return {
			...(fromCreate ?? status!),
			...(status ?? {}),
			billerooInvoiceReference:
				status?.billerooInvoiceReference?.trim() ||
				fromCreate?.billerooInvoiceReference?.trim() ||
				null,
			billerooPaymentEmail:
				status?.billerooPaymentEmail?.trim() || fromCreate?.billerooPaymentEmail?.trim() || null,
		}
	}, [status, createPayment.data])

	const billerooInvoiceReference =
		paymentStatusForLink?.billerooInvoiceReference?.trim() ||
		createPayment.data?.billerooInvoiceReference?.trim() ||
		null
	const billerooPaymentEmail =
		paymentStatusForLink?.billerooPaymentEmail?.trim() ||
		createPayment.data?.billerooPaymentEmail?.trim() ||
		null
	const awaitingBillerooEmail =
		Boolean(billerooInvoiceReference) && !paid && !paymentStatusForLink?.checkoutUrl?.trim()

	const autoCheckoutEnabled =
		buyOpen &&
		amountValid &&
		!paid &&
		!confirmingReturn &&
		supplementAckReady &&
		purchaseConfirmed &&
		channel === "altpaynet" &&
		/** Once a Billeroo invoice exists, never auto-create again. */
		!billerooInvoiceReference

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoSinglePaymentLink({
		enabled: autoCheckoutEnabled,
		paymentStatus: paymentStatusForLink,
		createPayment,
		resetKey: `${lockedAmountKey}:${confirmNonce}`,
	})

	const altPayNetInProgress =
		purchaseConfirmed || awaitingBillerooEmail || confirmingReturn || paid || preparing

	/** Reopen an unfinished bank transfer instead of starting a new purchase. */
	React.useEffect(() => {
		if (altpaynetEnabled || channel !== "altpaynet" || confirmingReturn) return
		setChannel("external")
	}, [altpaynetEnabled, channel, confirmingReturn])

	const openExternalPurchase = openExternalQ.data?.purchase ?? null
	React.useEffect(() => {
		if (!openExternalPurchase || externalIntentId || altPayNetInProgress) return
		setExternalIntentId(openExternalPurchase.paymentIntentId)
		setChannel("external")
		const n = Math.floor(openExternalPurchase.amountPhp)
		if (Number.isFinite(n) && n > 0) {
			prevLockedAmountRef.current = String(n)
			setAmountPhp(n)
		}
	}, [altPayNetInProgress, externalIntentId, openExternalPurchase])

	function startExternalPurchase() {
		createExternal.mutate(amountPhp, {
			onSuccess: result => setExternalIntentId(result.paymentIntentId),
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not start the bank transfer purchase."))
			},
		})
	}

	function resetExternalPurchase() {
		createExternal.reset()
		setExternalIntentId(null)
	}

	/** Allow another Confirm after a failed purchase attempt. */
	React.useEffect(() => {
		if (!checkoutError) return
		setPurchaseConfirmed(false)
	}, [checkoutError])

	const storageKey = activeIntentId || `token-amount-${lockedAmountKey}`
	React.useEffect(() => {
		/** Never overwrite the AltPayNet return gateway id with a checkout-URL extract. */
		if (!buyOpen || paid || !amountValid || confirmingReturn || awaitingBillerooEmail) return
		if (activeIntentId && readStoredTlpeCheckoutTransactionId(activeIntentId)) return
		storeTlpeCheckoutTransactionId(
			storageKey,
			paymentUrl || paymentStatusForLink?.checkoutUrl || null
		)
	}, [
		activeIntentId,
		amountValid,
		awaitingBillerooEmail,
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
				patchTokenBalanceCache(
					queryClient,
					payload.availableTokens,
					payload.tokenDebt,
					payload.postpaid
				)
			}
			if (payload.postpaid) {
				void queryClient.invalidateQueries({ queryKey: ["tokens", "postpaid"] })
			}
			if (payload.paymentIntentId) {
				void queryClient.invalidateQueries({
					queryKey: tokenPurchaseStatusQueryKey(payload.paymentIntentId),
				})
				void queryClient.invalidateQueries({ queryKey: OPEN_EXTERNAL_TOKEN_PURCHASE_QUERY_KEY })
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
		setPurchaseConfirmed(false)
		setConfirmNonce(0)
		setSupplementAckChecked(false)
		setAmountPhp(TOKEN_PURCHASE_DEFAULT_PHP)
		prevLockedAmountRef.current = String(TOKEN_PURCHASE_DEFAULT_PHP)
		resetExternalPurchase()
		setChannel(altpaynetEnabled ? "altpaynet" : "external")
	}

	function beginPurchaseFlow() {
		if (requiresSupplementAck && !supplementAckChecked) {
			setSupplementOpen(true)
			return
		}
		setBuyOpen(true)
	}

	function openBuyDialog() {
		if (tokenPurchaseDisabled) {
			toast.message("Coming soon", { description: TOKEN_PURCHASE_COMING_SOON_MESSAGE })
			return
		}
		beginPurchaseFlow()
	}

	function handleSupplementContinue() {
		setSupplementAckChecked(true)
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
			setSupplementAckChecked(false)
			setPurchaseConfirmed(false)
			if (paid || externalStatus?.paid) resetPurchaseState()
		}
	}

	const availableTokens = balanceQ.data?.availableTokens ?? 0
	const tokenDebt = balanceQ.data?.tokenDebt ?? 0
	const fromCancellationTokens = balanceQ.data?.fromCancellationTokens ?? 0
	const pendingApprovalTokens = balanceQ.data?.pendingApprovalTokens ?? 0
	const outstandingDebts = balanceQ.data?.outstandingDebts ?? []
	const postpaidRemainingTokens = balanceQ.data?.postpaid?.remainingTokens ?? null
	const showPostpaidTotal = postpaidActive && postpaidRemainingTokens !== null
	const pendingGrant = myGrantsQ.data?.items.find(item => item.status === "pending")
	const recentGrants = myGrantsQ.data?.items.slice(0, 8) ?? []
	const balanceErrorMessage = balanceQ.isError
		? getOrpcMutationErrorMessage(balanceQ.error, "Could not load Qredit balance.")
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
									{showPostpaidTotal ? "Available postpaid Qredits" : "Available Qredits"}
								</p>
								<Popover>
									<PopoverTrigger
										aria-label="How Qredits work"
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
										<p className="mb-2 text-sm font-medium">How Qredits work</p>
										<ul className="text-muted-foreground list-disc space-y-1.5 pl-4 text-xs leading-relaxed">
											{postpaidActive ? null : (
												<li>
													New accounts start with{" "}
													<span className="text-foreground font-medium">
														{TOKEN_SIGNUP_BONUS} free Qredits
													</span>
													.
												</li>
											)}
											<li>
												<span className="text-foreground font-medium">Free Qredits</span> are
												shared across your personal and firm workspaces and are spent before
												purchased Qredits.
											</li>
											<li>
												When a notarization session ends, you are charged{" "}
												<span className="text-foreground font-medium">
													1 Qredit per registered signer
												</span>{" "}
												(client, you, and witnesses). Recording and session length do not add extra
												Qredits.
											</li>
											{postpaidActive ? (
												<li>
													Anything your balance doesn&apos;t cover is{" "}
													<span className="text-foreground font-medium">
														billed on your monthly statement
													</span>{" "}
													(₱{TOKEN_PHP_PER_TOKEN} per Qredit), invoiced on the 1st.
												</li>
											) : (
												<li>
													Shortfall becomes{" "}
													<span className="text-foreground font-medium">debt</span> and must be
													cleared (
													{grantFromSubOrg
														? "via a grant from your sub-organization admin"
														: "via purchase"}
													) before starting another session.
												</li>
											)}
											<li>
												<span className="text-foreground font-medium">
													Identity verification (KYC)
												</span>{" "}
												on Profile is free — Qredits are only used for notarization sessions.
											</li>
											<li>
												{postpaidActive
													? "When you reach your postpaid limit, request a reload on this page. Reloads are still billed on your monthly statement."
													: grantFromSubOrg
														? "Grants from your sub-organization admin credit your balance; if you have debt, grants repay debt first."
														: `Purchases credit your balance; if you have debt, purchases repay debt first (₱${TOKEN_PHP_PER_TOKEN} = 1 Qredit).`}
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
										{formatTokens(
											showPostpaidTotal
												? availableTokens + Math.max(0, postpaidRemainingTokens)
												: availableTokens
										)}
									</p>
									{showPostpaidTotal && availableTokens > 0 ? (
										<p className="text-muted-foreground mt-1 text-sm">
											Includes {formatQreditsLabel(availableTokens)} from your balance
										</p>
									) : null}
									{pendingApprovalTokens > 0 ? (
										<p className="text-muted-foreground mt-1 text-sm">
											{formatQreditsLabel(pendingApprovalTokens)} pending approval
										</p>
									) : null}
									{fromCancellationTokens > 0 ? (
										<p className="text-muted-foreground mt-1 text-sm">
											{formatTokens(fromCancellationTokens)} from cancelled bookings
										</p>
									) : null}
									{showPostpaidTotal && postpaidRemainingTokens <= 0 ? (
										<p className="text-destructive mt-1 text-sm font-medium">
											Postpaid limit reached
										</p>
									) : null}
								</>
							)}
						</div>
					</div>
					{postpaidEnabled ? (
						<Link
							href={postpaidUsageHref() as Route}
							className={cn(
								buttonVariants({ size: "sm", variant: "outline" }),
								"shrink-0 self-start",
								isSummary ? "w-full sm:w-auto sm:self-center" : "sm:self-center"
							)}
						>
							View usage
						</Link>
					) : grantFromSubOrg ? null : tokenPurchaseDisabled ? (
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
											Increase Qredits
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
							Increase Qredits
						</Button>
					)}
				</div>

				{tokenDebt > 0 && !isSummary ? (
					<div className="space-y-2 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
						<p className="text-sm font-medium text-amber-900 dark:text-amber-100">
							Outstanding debt: {formatQreditsLabel(tokenDebt)}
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

			<PostpaidBillingCard compact={isSummary} />
			<NotarioBillingInvoicesCard compact={isSummary} />

			{grantFromSubOrg && !postpaidEnabled && !isSummary ? (
				<section className="space-y-3 rounded-lg border p-4">
					<div>
						<h2 className="text-sm font-semibold">Request Qredits from your admin</h2>
						<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
							Firm ENPs receive Qredits from the sub-organization inventory. Your admin reviews each
							request.
						</p>
					</div>
					{pendingGrant ? (
						<p className="text-sm">
							Pending request:{" "}
							<span className="font-medium tabular-nums">
								{formatQreditsLabel(pendingGrant.requestedTokens)}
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
							Request Qredits
						</Button>
					)}
					{recentGrants.length > 0 ? (
						<ul className="space-y-1.5 text-sm">
							{recentGrants.map(item => (
								<li key={item.id} className="flex items-center justify-between gap-3">
									<span className="tabular-nums">{formatQreditsLabel(item.requestedTokens)}</span>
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
									toast.error("Enter a positive Qredit amount")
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
								<DialogTitle>Request Qredits</DialogTitle>
								<DialogDescription>
									Enter how many Qredits you need. Your sub-organization admin will review this
									request.
								</DialogDescription>
							</DialogHeader>
							<div className="space-y-2">
								<Label htmlFor="enp-grant-tokens">Qredits</Label>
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

			<TokenPurchaseSupplementDialog
				open={supplementOpen}
				onOpenChange={setSupplementOpen}
				onContinue={handleSupplementContinue}
			/>

			<Dialog open={buyOpen} onOpenChange={handleBuyOpenChange}>
				<DialogContent className="max-h-[min(90vh,40rem)] overflow-y-auto sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Increase Your Qredits</DialogTitle>
						<DialogDescription>
							Choose a Qredit package to support your legal consultations and electronic
							notarization needs.
						</DialogDescription>
					</DialogHeader>

					{/* Postpaid terms. Separate from the description because `DialogDescription`
					    renders a single paragraph, and a nested <p> is invalid markup. */}
					<div className="text-muted-foreground space-y-2 text-sm">
						<p className="font-medium">₱{TOKEN_PHP_PER_TOKEN} = 1 Qredit</p>
						{channel === "external" ? (
							<p>
								You&apos;ll pay by bank transfer to Quanby and upload your receipt. Your Qredits are
								added once {brand.name} confirms the transfer.
							</p>
						) : (
							<>
								<p>
									Your selected Qredits will be added to your account under your postpaid plan.
									Billeroo will send your invoice to your registered email for monthly settlement.
									Increase in Qredits Limit is subject to {brand.name} approval.
								</p>
								<p>Enjoy uninterrupted access. Pay later.</p>
							</>
						)}
					</div>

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
											disabled={confirmingReturn || paid || Boolean(externalIntentId)}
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
												{formatQreditsLabel(tokens)}
											</p>
										</button>
									)
								})}
							</div>
							{amountValid ? (
								<p className="text-sm font-medium">
									{/* Not "Total due": under the postpaid plan nothing is payable here — this is
									    what the request is worth, settled on Billeroo's monthly invoice. */}
									Equivalent to {formatPhp(amountPhp)} · You get{" "}
									{formatQreditsLabel(tokensFromPhp(amountPhp))}
								</p>
							) : null}
						</div>

						<div className="space-y-2">
							<Label id="token-channel-label">Payment method</Label>
							<div
								role="radiogroup"
								aria-labelledby="token-channel-label"
								className="grid grid-cols-1 gap-2 sm:grid-cols-2"
							>
								{paymentChannelOptions.map(option => {
									const selected = channel === option.value
									return (
										<button
											key={option.value}
											type="button"
											role="radio"
											aria-checked={selected}
											disabled={altPayNetInProgress || Boolean(externalIntentId)}
											onClick={() => setChannel(option.value)}
											className={cn(
												"rounded-lg border px-3 py-2.5 text-left transition-colors",
												"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
												"disabled:pointer-events-none disabled:opacity-50",
												selected
													? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
													: "hover:bg-muted/50"
											)}
										>
											<p className="text-sm font-semibold">{option.label}</p>
											<p className="text-muted-foreground text-xs">{option.hint}</p>
										</button>
									)
								})}
							</div>
						</div>

						{channel === "external" ? (
							externalIntentId && externalStatus ? (
								<ExternalTokenPurchasePanel
									status={externalStatus}
									onCancelled={resetExternalPurchase}
									onBuyMore={resetPurchaseState}
									onDone={() => handleBuyOpenChange(false)}
								/>
							) : externalIntentId ? (
								<p className="text-muted-foreground text-center text-sm">Loading your purchase…</p>
							) : amountValid ? (
								<div className="space-y-2">
									<p className="text-muted-foreground text-xs leading-relaxed">
										Confirming shows Quanby&apos;s Landbank account. Transfer the amount, then upload
										your receipt — your Qredits are added once Quanby confirms the transfer.
									</p>
									<Button
										type="button"
										className="w-full"
										disabled={createExternal.isPending}
										onClick={startExternalPurchase}
									>
										Confirm purchase · {formatPhp(amountPhp)} ·{" "}
										{formatQreditsLabel(tokensFromPhp(amountPhp))}
									</Button>
								</div>
							) : null
						) : paid ? (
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
										{status?.billerooInvoiceReference ? (
											<p className="text-muted-foreground text-left text-xs leading-relaxed">
												{formatQreditsLabel(status.tokensToCredit ?? tokensFromPhp(amountPhp))} are
												pending approval. They&apos;ll be added to your balance once{" "}
												{brand.shortName} approves the vouchers.
											</p>
										) : (
											<p className="text-muted-foreground text-left text-xs leading-relaxed">
												{formatQreditsLabel(status?.tokensToCredit ?? tokensFromPhp(amountPhp))}{" "}
												credited
												{status?.availableTokens !== undefined
													? ` · balance ${formatTokens(status.availableTokens)}`
													: ` · balance ${formatTokens(availableTokens)}`}
												.
											</p>
										)}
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
									Confirming your payment…
								</p>
								<p className="text-muted-foreground text-center text-xs">
									Your balance will update as soon as payment is verified.
								</p>
							</div>
						) : amountValid ? (
							<div className="space-y-3">
								{!purchaseConfirmed && !awaitingBillerooEmail && !linkReady ? (
									<div className="space-y-2">
										<p className="text-muted-foreground text-xs leading-relaxed">
											Confirming sends a verification email to you. Once verified, our Marketing and
											Sales Team reviews the request — Qredits are added after approval.
										</p>
										<Button
											type="button"
											className="w-full"
											disabled={preparing || createPayment.isPending}
											onClick={() => {
												setConfirmNonce(n => n + 1)
												setPurchaseConfirmed(true)
											}}
										>
											Confirm Qredit Increase Request · {formatPhp(amountPhp)}
										</Button>
									</div>
								) : null}

								{preparing ? (
									<p className="text-muted-foreground text-center text-xs">
										Creating your Billeroo invoice — it will be sent to your email…
									</p>
								) : null}

								{checkoutError ? (
									<p className="text-destructive text-center text-xs" role="alert">
										{checkoutError}
									</p>
								) : null}

								{awaitingBillerooEmail ? (
									<div className="space-y-3">
										<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												strokeWidth={2}
												className="text-emerald-600 dark:text-emerald-400"
											/>
											<AlertTitle className="text-emerald-800 dark:text-emerald-200">
												Request successful
											</AlertTitle>
										</Alert>

										<Alert>
											<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
											<AlertTitle>Transaction Verification Required</AlertTitle>
											<AlertDescription>
												<div className="text-muted-foreground space-y-2 text-left text-xs leading-relaxed">
													<p>
														We&apos;ve sent a verification email to{" "}
														{billerooPaymentEmail ? (
															<span className="text-foreground font-medium">
																{billerooPaymentEmail}
															</span>
														) : (
															"your registered email"
														)}{" "}
														to confirm that you authorized this transaction. Please check your inbox
														and complete the verification process.
													</p>
													<p>
														Once verified, our Marketing and Sales Team will review your request and
														provide an update within 3 business days. Additional documents may be
														requested to support the review and approval process.
													</p>
													<p>
														Your additional Qredits will be reflected in your account once your
														request has been approved by our Marketing and Sales Team and the
														transaction has been cleared by our Accounting Team.
													</p>
													<p>Thank you for your patience.</p>
													{/* Not part of the message, but the one thing support will ask for. */}
													{billerooInvoiceReference ? (
														<p className="text-muted-foreground/80">
															Reference: {billerooInvoiceReference}
														</p>
													) : null}
												</div>
											</AlertDescription>
										</Alert>
									</div>
								) : null}

								{!awaitingBillerooEmail && linkReady && paymentUrl ? (
									<MeetingPaymentLinkDisplay
										paymentUrl={paymentUrl}
										brandLabel={paymentStatusForLink?.selectedPaymentBrand ?? "Checkout"}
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
