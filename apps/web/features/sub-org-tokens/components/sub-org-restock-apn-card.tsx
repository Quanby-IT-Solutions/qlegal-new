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
	type SubOrgRestockPurchaseStatus,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	useAutoSinglePaymentLink,
	useAutoTlpePaymentLink,
} from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	clearStoredTlpeCheckoutTransactionId,
	readStoredTlpeCheckoutTransactionId,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { cn } from "@/core/lib/utils"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import { isVisaClickToPayBrand } from "@/features/payments/lib/visa-click-to-pay-brand"
import {
	clearStoredLastSubOrgRestockIntentId,
	readStoredLastSubOrgRestockIntentId,
	storeLastSubOrgRestockIntentId,
	subOrgRestockPurchaseStatusQueryKey,
	subOrgTokenPoolQueryKey,
	useCreateSubOrgRestockPurchaseMutation,
	useSubOrgRestockPaymentBrandsQuery,
	useSubOrgRestockPurchaseReturnFromAltPayNet,
	useSubOrgRestockPurchaseStatusQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"
import { formatQreditsLabel, QREDITS_PLURAL } from "@/features/tokens/lib/token-display"

function formatPhp(n: number): string {
	return `₱${n.toLocaleString("en-PH")}`
}

function tokensFromPhp(amountPhp: number): number {
	return Math.floor(amountPhp / TOKEN_PHP_PER_TOKEN)
}

/** Restock packs (₱50 = 1 Qredit). The personal Increase Qredits ladder now starts at 20 Qredits; this one is unchanged. */
const RESTOCK_PRESETS_PHP: number[] = [50, 100, 150, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000]

const DEFAULT_RESTOCK_PHP = 500

function parseCustomRestockPhp(raw: string): number | null {
	const cleaned = raw.replace(/[^\d]/g, "").trim()
	if (!cleaned) return null
	const n = Math.floor(Number(cleaned))
	if (!Number.isFinite(n) || n <= 0) return null
	return n
}

/** Firm inventory restock — Billeroo email invoice when configured, else AltPayNet brands + Others amount. */
export function SubOrgRestockApnCard() {
	const queryClient = useQueryClient()
	const searchParams = useSearchParams()
	const returnPaymentIntentId = searchParams.get("paymentIntentId")?.trim() || ""
	const isPaymentReturn =
		searchParams.get("payment") === "return" ||
		Boolean(returnPaymentIntentId) ||
		Boolean(searchParams.get("transaction_id")?.trim() || searchParams.get("transactionId")?.trim())

	const [restockOpen, setRestockOpen] = React.useState(false)
	const [amountMode, setAmountMode] = React.useState<"preset" | "other">("preset")
	const [amountPhp, setAmountPhp] = React.useState(DEFAULT_RESTOCK_PHP)
	const [customAmountText, setCustomAmountText] = React.useState("")
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	/** Billeroo: user must confirm before purchase-request. */
	const [purchaseConfirmed, setPurchaseConfirmed] = React.useState(false)
	const [confirmNonce, setConfirmNonce] = React.useState(0)
	const [pendingIntentId, setPendingIntentId] = React.useState<string | null>(() =>
		typeof window !== "undefined" ? readStoredLastSubOrgRestockIntentId() : null
	)
	const [confirmingReturn, setConfirmingReturn] = React.useState(() =>
		typeof window !== "undefined"
			? Boolean(
					new URLSearchParams(window.location.search).get("payment") === "return" ||
					new URLSearchParams(window.location.search).get("paymentIntentId")?.trim() ||
					new URLSearchParams(window.location.search).get("transaction_id")?.trim()
				)
			: false
	)

	const paidHandledRef = React.useRef(false)
	const prevLockedAmountRef = React.useRef("")
	const amountHydratedFromStatusRef = React.useRef(false)

	const effectiveAmountPhp =
		amountMode === "other" ? (parseCustomRestockPhp(customAmountText) ?? 0) : amountPhp

	const amountValid =
		effectiveAmountPhp >= TOKEN_PURCHASE_MIN_PHP &&
		effectiveAmountPhp <= TOKEN_PURCHASE_MAX_PHP &&
		effectiveAmountPhp % TOKEN_PHP_PER_TOKEN === 0

	const customAmountHint =
		amountMode === "other" && customAmountText.trim().length > 0 && !amountValid
			? `Enter a multiple of ${formatPhp(TOKEN_PHP_PER_TOKEN)} between ${formatPhp(TOKEN_PURCHASE_MIN_PHP)} and ${formatPhp(TOKEN_PURCHASE_MAX_PHP)}`
			: null

	const lockedAmountKey = amountValid ? `${amountMode}:${effectiveAmountPhp}` : ""
	const createRestock = useCreateSubOrgRestockPurchaseMutation(
		amountValid ? effectiveAmountPhp : null
	)
	const presetOptions = RESTOCK_PRESETS_PHP.filter(
		n => n >= TOKEN_PURCHASE_MIN_PHP && n <= TOKEN_PURCHASE_MAX_PHP && n % TOKEN_PHP_PER_TOKEN === 0
	)

	const trackIntentId = React.useCallback(
		(paymentIntentId: string, opts?: { confirming?: boolean }) => {
			const id = paymentIntentId.trim()
			if (!id) return
			storeLastSubOrgRestockIntentId(id)
			setPendingIntentId(id)
			if (opts?.confirming) {
				setConfirmingReturn(true)
				setRestockOpen(true)
			}
		},
		[]
	)

	useSubOrgRestockPurchaseReturnFromAltPayNet({
		onIntent: id => trackIntentId(id, { confirming: true }),
		onPaid: status => {
			setConfirmingReturn(false)
			toast.success(
				typeof status.availableTokens === "number"
					? `${formatQreditsLabel(status.tokensToCredit)} restocked · inventory ${status.availableTokens.toLocaleString("en-PH")}`
					: `${formatQreditsLabel(status.tokensToCredit)} restocked`
			)
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
		},
	})

	React.useEffect(() => {
		if (returnPaymentIntentId) {
			trackIntentId(returnPaymentIntentId, { confirming: true })
			return
		}
		if (!isPaymentReturn) return
		const stored = readStoredLastSubOrgRestockIntentId()
		if (stored) trackIntentId(stored, { confirming: true })
	}, [isPaymentReturn, returnPaymentIntentId, trackIntentId])

	/** Reset checkout when the amount changes while the dialog is open (not during return confirm). */
	React.useEffect(() => {
		if (!restockOpen) {
			prevLockedAmountRef.current = lockedAmountKey
			return
		}
		const prev = prevLockedAmountRef.current
		prevLockedAmountRef.current = lockedAmountKey
		if (!lockedAmountKey || !prev || prev === lockedAmountKey) return
		if (confirmingReturn) return
		createRestock.reset()
		setPendingIntentId(null)
		setSelectedBrandLabel("")
		setPurchaseConfirmed(false)
		paidHandledRef.current = false
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: amount-change reset only
	}, [restockOpen, lockedAmountKey, confirmingReturn])

	const brandsQ = useSubOrgRestockPaymentBrandsQuery(true)
	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])
	const checkoutMode = brandsQ.data?.checkoutMode === "billeroo" ? "billeroo" : "tlpe"
	const isBillerooMode = checkoutMode === "billeroo"
	const brandsErrorMessage = brandsQ.isError
		? getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")
		: null

	React.useEffect(() => {
		if (isBillerooMode || !brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands, isBillerooMode])

	const activeIntentId = pendingIntentId || returnPaymentIntentId || null
	const statusQ = useSubOrgRestockPurchaseStatusQuery(activeIntentId, {
		enabled: Boolean(activeIntentId),
	})
	const status = statusQ.data as SubOrgRestockPurchaseStatus | undefined
	const paid = status?.paid ?? false
	const activeCheckoutBrand = status?.selectedPaymentBrand ?? null
	const hasActiveCheckout = Boolean(status?.checkoutUrl?.trim() || status?.qrCode?.trim())

	React.useEffect(() => {
		if (!confirmingReturn) {
			amountHydratedFromStatusRef.current = false
			return
		}
		if (!status?.amountPhp || amountHydratedFromStatusRef.current) return
		const n = Math.floor(status.amountPhp)
		if (n < TOKEN_PURCHASE_MIN_PHP || n > TOKEN_PURCHASE_MAX_PHP || n % TOKEN_PHP_PER_TOKEN !== 0) {
			return
		}
		amountHydratedFromStatusRef.current = true
		if (RESTOCK_PRESETS_PHP.includes(n)) {
			setAmountMode("preset")
			setAmountPhp(n)
			setCustomAmountText("")
		} else {
			setAmountMode("other")
			setCustomAmountText(String(n))
			setAmountPhp(n)
		}
	}, [confirmingReturn, status?.amountPhp])

	const syncedCheckoutBrandRef = React.useRef(false)
	React.useEffect(() => {
		syncedCheckoutBrandRef.current = false
	}, [activeIntentId, lockedAmountKey])

	React.useEffect(() => {
		if (isBillerooMode || paid || syncedCheckoutBrandRef.current || createRestock.isPending) return
		if (!activeCheckoutBrand || !hasActiveCheckout) return
		syncedCheckoutBrandRef.current = true
		setSelectedBrandLabel(prev => (prev === activeCheckoutBrand ? prev : activeCheckoutBrand))
	}, [activeCheckoutBrand, createRestock.isPending, hasActiveCheckout, isBillerooMode, paid])

	React.useEffect(() => {
		if (!createRestock.data?.paymentIntentId) return
		trackIntentId(createRestock.data.paymentIntentId)
	}, [createRestock.data?.paymentIntentId, trackIntentId])

	const paymentStatusForLink: SubOrgRestockPurchaseStatus | undefined = React.useMemo(() => {
		const fromCreate = createRestock.data
			? {
					paymentIntentId: createRestock.data.paymentIntentId,
					status: createRestock.data.status,
					paid: createRestock.data.status === "succeeded",
					amountPhp: createRestock.data.amountPhp,
					tokensToCredit: createRestock.data.tokensToCredit,
					checkoutUrl: createRestock.data.checkoutUrl,
					qrCode: createRestock.data.qrCode,
					selectedPaymentBrand: createRestock.data.selectedPaymentBrand,
					billerooInvoiceReference: createRestock.data.billerooInvoiceReference,
					billerooPaymentEmail: createRestock.data.billerooPaymentEmail,
				}
			: undefined
		if (!status && !fromCreate) return undefined
		return {
			paymentIntentId: status?.paymentIntentId ?? fromCreate!.paymentIntentId,
			status: status?.status ?? fromCreate!.status,
			paid: status?.paid ?? fromCreate!.paid,
			amountPhp: status?.amountPhp ?? fromCreate!.amountPhp,
			tokensToCredit: status?.tokensToCredit ?? fromCreate!.tokensToCredit,
			checkoutUrl: status?.checkoutUrl ?? fromCreate?.checkoutUrl,
			qrCode: status?.qrCode ?? fromCreate?.qrCode,
			selectedPaymentBrand: status?.selectedPaymentBrand ?? fromCreate?.selectedPaymentBrand,
			availableTokens: status?.availableTokens,
			billerooInvoiceReference:
				status?.billerooInvoiceReference?.trim() ||
				fromCreate?.billerooInvoiceReference?.trim() ||
				null,
			billerooPaymentEmail:
				status?.billerooPaymentEmail?.trim() || fromCreate?.billerooPaymentEmail?.trim() || null,
		}
	}, [createRestock.data, status])

	const billerooInvoiceReference =
		paymentStatusForLink?.billerooInvoiceReference?.trim() ||
		createRestock.data?.billerooInvoiceReference?.trim() ||
		""
	const billerooPaymentEmail =
		paymentStatusForLink?.billerooPaymentEmail?.trim() ||
		createRestock.data?.billerooPaymentEmail?.trim() ||
		""
	const awaitingBillerooEmail =
		Boolean(billerooInvoiceReference) && !paid && !paymentStatusForLink?.checkoutUrl?.trim()

	const selectedBrand = React.useMemo(
		() => brands.find(brand => brand.label === selectedBrandLabel) ?? null,
		[brands, selectedBrandLabel]
	)
	const visaClickToPaySelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	const billerooAutoEnabled =
		isBillerooMode &&
		restockOpen &&
		amountValid &&
		!paid &&
		!confirmingReturn &&
		purchaseConfirmed &&
		!billerooInvoiceReference

	const tlpeAutoEnabled =
		!isBillerooMode &&
		restockOpen &&
		amountValid &&
		!paid &&
		!confirmingReturn &&
		Boolean(brands.length) &&
		!visaClickToPaySelected

	const billerooLink = useAutoSinglePaymentLink({
		enabled: billerooAutoEnabled,
		paymentStatus: paymentStatusForLink,
		createPayment: createRestock,
		resetKey: `${lockedAmountKey}:${confirmNonce}`,
	})
	const tlpeLink = useAutoTlpePaymentLink({
		enabled: tlpeAutoEnabled,
		selectedBrandLabel,
		paymentStatus: paymentStatusForLink,
		createPayment: createRestock,
	})

	const paymentUrl = isBillerooMode ? billerooLink.paymentUrl : tlpeLink.paymentUrl
	const linkReady = isBillerooMode ? billerooLink.linkReady : tlpeLink.linkReady
	const preparing = isBillerooMode ? billerooLink.preparing : tlpeLink.preparing
	const checkoutError = isBillerooMode ? billerooLink.checkoutError : tlpeLink.checkoutError

	const storageKey = activeIntentId || `restock-amount-${lockedAmountKey}`
	React.useEffect(() => {
		if (!restockOpen || paid || !amountValid || confirmingReturn) return
		if (activeIntentId && readStoredTlpeCheckoutTransactionId(activeIntentId)) return
		storeTlpeCheckoutTransactionId(
			storageKey,
			paymentUrl || paymentStatusForLink?.checkoutUrl || null
		)
	}, [
		activeIntentId,
		amountValid,
		confirmingReturn,
		paid,
		paymentUrl,
		paymentStatusForLink?.checkoutUrl,
		restockOpen,
		storageKey,
	])

	React.useEffect(() => {
		if (!paid || !activeIntentId) return
		clearStoredTlpeCheckoutTransactionId(activeIntentId)
		clearStoredTlpeCheckoutTransactionId(`restock-amount-${lockedAmountKey}`)
	}, [activeIntentId, lockedAmountKey, paid])

	useRefetchOnPaymentReturn(
		() => void statusQ.refetch(),
		restockOpen && Boolean(activeIntentId) && !paid
	)

	React.useEffect(() => {
		if (!paid) {
			paidHandledRef.current = false
			return
		}
		if (paidHandledRef.current) return
		paidHandledRef.current = true
		setConfirmingReturn(false)
		clearStoredLastSubOrgRestockIntentId()
		void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
		if (activeIntentId) {
			void queryClient.invalidateQueries({
				queryKey: subOrgRestockPurchaseStatusQueryKey(activeIntentId),
			})
		}
	}, [activeIntentId, paid, queryClient])

	function resetRestockState() {
		createRestock.reset()
		amountHydratedFromStatusRef.current = false
		paidHandledRef.current = false
		clearStoredLastSubOrgRestockIntentId()
		setConfirmingReturn(false)
		setPendingIntentId(null)
		setSelectedBrandLabel("")
		setPurchaseConfirmed(false)
		setAmountMode("preset")
		setAmountPhp(DEFAULT_RESTOCK_PHP)
		setCustomAmountText("")
		prevLockedAmountRef.current = `preset:${DEFAULT_RESTOCK_PHP}`
	}

	function openRestockDialog() {
		resetRestockState()
		setRestockOpen(true)
	}

	function handleRestockOpenChange(open: boolean) {
		setRestockOpen(open)
		if (!open && !confirmingReturn) {
			createRestock.reset()
			setPendingIntentId(null)
			setSelectedBrandLabel("")
			setPurchaseConfirmed(false)
		}
	}

	const busyConfirming = confirmingReturn && !paid

	return (
		<div className="space-y-3 rounded-lg border p-4">
			<div>
				<p className="text-sm font-semibold">
					{isBillerooMode ? "Restock Qredits" : "Restock with AltPayNet"}
				</p>
				<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
					{isBillerooMode
						? `Pay via the invoice Billeroo sends to your email (${formatPhp(TOKEN_PHP_PER_TOKEN)} = 1 Qredit). You can also restock via bank transfer below.`
						: `Pay online to credit firm ${QREDITS_PLURAL} immediately (${formatPhp(TOKEN_PHP_PER_TOKEN)} = 1 Qredit). You can also restock via bank transfer below.`}
				</p>
			</div>

			{paid ? (
				<p className="rounded-md border border-emerald-600/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200">
					Restock complete
					{status?.tokensToCredit ? ` · ${formatQreditsLabel(status.tokensToCredit)} credited` : ""}
				</p>
			) : null}

			{confirmingReturn && !paid && !restockOpen ? (
				<p className="text-muted-foreground text-xs">
					Confirming payment…
					<button
						type="button"
						className="text-foreground ml-1 underline underline-offset-2"
						onClick={() => setRestockOpen(true)}
					>
						View status
					</button>
				</p>
			) : null}

			{!paid ? (
				<Button type="button" onClick={openRestockDialog} disabled={busyConfirming}>
					{confirmingReturn ? "Continue restock…" : "Restock"}
				</Button>
			) : (
				<Button type="button" variant="outline" onClick={openRestockDialog}>
					Restock again
				</Button>
			)}

			<Dialog open={restockOpen} onOpenChange={handleRestockOpenChange}>
				<DialogContent className="max-h-[min(90vh,40rem)] overflow-y-auto sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Restock {QREDITS_PLURAL}</DialogTitle>
						<DialogDescription>
							{isBillerooMode
								? `Choose a pack — ${formatPhp(TOKEN_PHP_PER_TOKEN)} = 1 Qredit. You'll pay via the invoice Billeroo sends to your email.`
								: `Choose a pack — ${formatPhp(TOKEN_PHP_PER_TOKEN)} = 1 Qredit.`}
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4">
						<div className="space-y-2">
							<Label id="restock-amount-label">Amount</Label>
							<div
								role="group"
								aria-labelledby="restock-amount-label"
								className="grid grid-cols-2 gap-2 sm:grid-cols-3"
							>
								{presetOptions.map(preset => {
									const selected = amountMode === "preset" && amountPhp === preset
									const tokens = tokensFromPhp(preset)
									return (
										<button
											key={preset}
											type="button"
											disabled={confirmingReturn || paid}
											aria-pressed={selected}
											onClick={() => {
												setAmountMode("preset")
												setAmountPhp(preset)
												setCustomAmountText("")
											}}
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
								<button
									type="button"
									disabled={confirmingReturn || paid}
									aria-pressed={amountMode === "other"}
									onClick={() => {
										setAmountMode("other")
										if (!customAmountText.trim()) {
											setCustomAmountText(String(amountPhp))
										}
									}}
									className={cn(
										"rounded-lg border px-3 py-2.5 text-left transition-colors",
										"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
										"disabled:pointer-events-none disabled:opacity-50",
										amountMode === "other"
											? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
											: "hover:bg-muted/50"
									)}
								>
									<p className="text-sm font-semibold">Others</p>
									<p className="text-muted-foreground text-xs">Custom amount</p>
								</button>
							</div>

							{amountMode === "other" ? (
								<div className="space-y-1.5">
									<Label htmlFor="restock-custom-amount">Custom amount (₱)</Label>
									<Input
										id="restock-custom-amount"
										inputMode="numeric"
										placeholder={`e.g. ${TOKEN_PHP_PER_TOKEN * 15}`}
										value={customAmountText}
										disabled={confirmingReturn || paid}
										onChange={e => setCustomAmountText(e.target.value)}
										aria-invalid={Boolean(customAmountHint)}
									/>
									{customAmountHint ? (
										<p className="text-destructive text-xs">{customAmountHint}</p>
									) : amountValid ? (
										<p className="text-muted-foreground text-xs tabular-nums">
											You get {formatQreditsLabel(tokensFromPhp(effectiveAmountPhp))}
										</p>
									) : (
										<p className="text-muted-foreground text-xs">
											Multiples of {formatPhp(TOKEN_PHP_PER_TOKEN)} ·{" "}
											{formatPhp(TOKEN_PURCHASE_MIN_PHP)}–{formatPhp(TOKEN_PURCHASE_MAX_PHP)}
										</p>
									)}
								</div>
							) : null}

							{amountValid ? (
								<p className="text-sm font-medium">
									Total due: {formatPhp(effectiveAmountPhp)} · You get{" "}
									{formatQreditsLabel(tokensFromPhp(effectiveAmountPhp))}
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
											{formatQreditsLabel(
												status?.tokensToCredit ?? tokensFromPhp(effectiveAmountPhp)
											)}{" "}
											restocked
											{typeof status?.availableTokens === "number"
												? ` · inventory ${status.availableTokens.toLocaleString("en-PH")}`
												: ""}
											.
										</p>
									</AlertDescription>
								</Alert>
								<div className="flex flex-wrap gap-2">
									<Button type="button" variant="outline" size="sm" onClick={resetRestockState}>
										Restock more
									</Button>
									<Button type="button" size="sm" onClick={() => handleRestockOpenChange(false)}>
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
									Firm inventory will update as soon as payment is verified.
								</p>
							</div>
						) : amountValid ? (
							<div className="space-y-3">
								{isBillerooMode ? (
									<>
										{!purchaseConfirmed && !awaitingBillerooEmail && !linkReady ? (
											<div className="space-y-2">
												<p className="text-muted-foreground text-xs leading-relaxed">
													Confirming creates a Billeroo invoice and emails it to you. Open that
													email to pay — firm Qredits credit after Billeroo confirms payment.
												</p>
												<Button
													type="button"
													className="w-full"
													disabled={preparing || createRestock.isPending}
													onClick={() => {
														setConfirmNonce(n => n + 1)
														setPurchaseConfirmed(true)
													}}
												>
													Confirm restock · {formatPhp(effectiveAmountPhp)} ·{" "}
													{formatQreditsLabel(tokensFromPhp(effectiveAmountPhp))}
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
											<Alert>
												<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
												<AlertTitle>Pay via email</AlertTitle>
												<AlertDescription>
													<p className="text-muted-foreground text-left text-xs leading-relaxed">
														We sent a Billeroo purchase request
														{billerooInvoiceReference ? ` (${billerooInvoiceReference})` : ""}.
														Check
														{billerooPaymentEmail ? (
															<>
																{" "}
																<span className="text-foreground font-medium">
																	{billerooPaymentEmail}
																</span>
															</>
														) : (
															" your email"
														)}{" "}
														to complete payment. Firm Qredits will appear here once Billeroo
														confirms generation.
													</p>
												</AlertDescription>
											</Alert>
										) : null}
									</>
								) : (
									<>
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
												Visa Click to Pay is only available for booking quotes. Choose another
												payment method to restock {QREDITS_PLURAL}.
											</p>
										) : null}

										{preparing ? (
											<p className="text-muted-foreground text-center text-xs">
												Preparing checkout…
											</p>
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
									</>
								)}
							</div>
						) : null}
					</div>
				</DialogContent>
			</Dialog>
		</div>
	)
}
