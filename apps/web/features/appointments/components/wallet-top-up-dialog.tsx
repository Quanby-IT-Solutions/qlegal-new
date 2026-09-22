"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import {
	WALLET_TOPUP_MAX_PHP,
	WALLET_TOPUP_MIN_PHP,
	WALLET_TOPUP_STEP_PHP,
	type WalletTopUpStatus,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { storeTlpeCheckoutTransactionId } from "@/core/lib/tlpe-transaction-id"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	clearStoredLastWalletTopUpIntentId,
	patchWalletBalanceCache,
	readStoredLastWalletTopUpIntentId,
	storeLastWalletTopUpIntentId,
	useCreateWalletTopUpMutation,
	useWalletTopUpBrandsQuery,
	useWalletTopUpStatusQuery,
} from "@/features/appointments/api/wallet.hooks"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import { isVisaClickToPayBrand } from "@/features/payments/lib/visa-click-to-pay-brand"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const TOPUP_PRESETS_PHP = [5, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000] as const

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function WalletTopUpDialog({
	open,
	onOpenChange,
	onPaid,
	initialAmountPhp = 500,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** Called after a successful top-up (status paid or WS). */
	onPaid?: (status: WalletTopUpStatus) => void
	initialAmountPhp?: number
}) {
	const queryClient = useQueryClient()
	const createTopUp = useCreateWalletTopUpMutation()
	const brandsQ = useWalletTopUpBrandsQuery(open)

	const [amountPhp, setAmountPhp] = React.useState(initialAmountPhp)
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")
	const [activeIntentId, setActiveIntentId] = React.useState<string | null>(() =>
		typeof window !== "undefined" ? readStoredLastWalletTopUpIntentId() : null
	)
	const paidNotifiedRef = React.useRef<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		setAmountPhp(initialAmountPhp)
		paidNotifiedRef.current = null
	}, [open, initialAmountPhp])

	const statusQ = useWalletTopUpStatusQuery(activeIntentId, {
		enabled: open && Boolean(activeIntentId),
	})
	const status = statusQ.data as WalletTopUpStatus | undefined
	const paid = status?.paid ?? false

	async function refreshWalletQueries() {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: ["wallet"] }),
			queryClient.invalidateQueries({ queryKey: api.appointment.list.key() }),
			queryClient.invalidateQueries({
				predicate: q => JSON.stringify(q.queryKey).includes("getUploadLimitPaymentStatus"),
			}),
		])
	}

	React.useEffect(() => {
		if (!paid || !status || !activeIntentId) return
		if (paidNotifiedRef.current === activeIntentId) return
		paidNotifiedRef.current = activeIntentId
		if (typeof status.availableBalancePhp === "number") {
			patchWalletBalanceCache(queryClient, status.availableBalancePhp)
		}
		void refreshWalletQueries()
		onPaid?.(status)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [activeIntentId, paid, status?.paymentIntentId, status?.availableBalancePhp])

	React.useEffect(() => {
		if (!open) return
		const off = subscribeQlegalEvent("wallet:topup-updated", event => {
			if (activeIntentId && event.paymentIntentId !== activeIntentId) return
			void statusQ.refetch()
			void refreshWalletQueries()
		})
		return () => off()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [activeIntentId, open, statusQ])

	const brands = brandsQ.data?.brands
	React.useEffect(() => {
		if (!brands?.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	const selectedBrand = brands?.find(b => b.label === selectedBrandLabel) ?? null
	const visaSelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	const selectAmount = React.useCallback(
		(next: number) => {
			setAmountPhp(next)
			setActiveIntentId(null)
			clearStoredLastWalletTopUpIntentId()
			createTopUp.reset()
			paidNotifiedRef.current = null
		},
		[createTopUp]
	)

	const createPayment = React.useMemo(
		() => ({
			isPending: createTopUp.isPending,
			mutateAsync: async (input?: { paymentOptionCode?: string }) => {
				const result = await createTopUp.mutateAsync({
					amountPhp,
					paymentOptionCode: input?.paymentOptionCode ?? (selectedBrandLabel || undefined),
				})
				storeLastWalletTopUpIntentId(result.paymentIntentId)
				setActiveIntentId(result.paymentIntentId)
				if (result.checkoutUrl) {
					storeTlpeCheckoutTransactionId(result.paymentIntentId, result.checkoutUrl)
				}
				return result
			},
		}),
		[amountPhp, createTopUp, selectedBrandLabel]
	)

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled:
			open &&
			Boolean(brands?.length) &&
			!paid &&
			!visaSelected &&
			amountPhp >= WALLET_TOPUP_MIN_PHP,
		selectedBrandLabel,
		paymentStatus: status
			? {
					checkoutUrl: status.checkoutUrl ?? null,
					qrCode: status.qrCode ?? null,
					selectedPaymentBrand: status.selectedPaymentBrand ?? null,
					paid: status.paid,
				}
			: undefined,
		createPayment,
	})

	function handleOpenChange(next: boolean) {
		onOpenChange(next)
		if (!next && paid) {
			setActiveIntentId(null)
			clearStoredLastWalletTopUpIntentId()
			createTopUp.reset()
			setAmountPhp(initialAmountPhp)
		}
	}

	/** Allow parent to resume an in-flight intent (e.g. return from AltPayNet). */
	React.useEffect(() => {
		if (!open) return
		const stored = readStoredLastWalletTopUpIntentId()
		if (stored && !activeIntentId) setActiveIntentId(stored)
	}, [open, activeIntentId])

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="overflow-hidden p-0 sm:max-w-md">
				<div className="border-border/70 from-primary/[0.08] via-background to-background relative overflow-hidden border-b bg-linear-to-br px-5 pt-5 pb-4 sm:px-6">
					<div
						aria-hidden
						className="bg-primary/15 pointer-events-none absolute -top-16 -right-10 size-40 rounded-full blur-3xl"
					/>
					<div
						aria-hidden
						className="bg-accent/10 pointer-events-none absolute -bottom-20 -left-8 size-36 rounded-full blur-3xl"
					/>
					<DialogHeader className="relative text-left">
						<DialogTitle className="font-poppins">Top up wallet</DialogTitle>
						<DialogDescription className="font-montserrat">
							Add prepaid peso via Online Payment. Amounts from {formatPhp(WALLET_TOPUP_MIN_PHP)} to{" "}
							{formatPhp(WALLET_TOPUP_MAX_PHP)}.
						</DialogDescription>
					</DialogHeader>
				</div>
				<div className="space-y-3 px-5 py-4 sm:px-6">
					<div className="flex flex-wrap gap-2">
						{TOPUP_PRESETS_PHP.filter(
							n =>
								n >= WALLET_TOPUP_MIN_PHP &&
								n <= WALLET_TOPUP_MAX_PHP &&
								n % WALLET_TOPUP_STEP_PHP === 0
						).map(preset => (
							<Button
								key={preset}
								type="button"
								size="sm"
								variant={amountPhp === preset ? "default" : "outline"}
								className={
									amountPhp === preset
										? undefined
										: "border-primary/20 hover:border-primary/40 hover:bg-primary/5"
								}
								onClick={() => selectAmount(preset)}
								disabled={createTopUp.isPending}
							>
								{formatPhp(preset)}
							</Button>
						))}
					</div>

					{paid ? (
						<p className="rounded-lg border border-emerald-600/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200">
							Top-up complete · {formatPhp(status?.amountPhp ?? amountPhp)}
						</p>
					) : null}

					{!paid && brandsQ.isLoading ? (
						<p className="text-muted-foreground text-xs">Loading payment options…</p>
					) : null}
					{!paid && brandsQ.isError ? (
						<p className="text-destructive text-xs" role="alert">
							{getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")}
						</p>
					) : null}
					{!paid && brands && brands.length > 0 ? (
						<MeetingPaymentBrandPicker
							brands={brands}
							selectedLabel={selectedBrandLabel}
							onSelect={setSelectedBrandLabel}
							disabled={preparing || createTopUp.isPending}
						/>
					) : null}

					{preparing ? (
						<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
					) : null}
					{checkoutError ? (
						<p className="text-destructive text-center text-xs" role="alert">
							{checkoutError}
						</p>
					) : null}
					{!paid && !visaSelected && linkReady && paymentUrl ? (
						<MeetingPaymentLinkDisplay
							paymentUrl={paymentUrl}
							brandLabel={status?.selectedPaymentBrand ?? selectedBrandLabel}
						/>
					) : null}
				</div>
				<DialogFooter className="border-border/70 border-t px-5 py-4 sm:px-6">
					<Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
						{paid ? "Done" : "Close"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
