"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	patchBookingQuotePaymentStatusCache,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useSimulateMeetingPaymentMutation } from "@/features/appointments/api/meeting.hooks"
import {
	useApplyWalletToQuoteMutation,
	useWalletQuery,
} from "@/features/appointments/api/wallet.hooks"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import { WalletTopUpDialog } from "@/features/appointments/components/wallet-top-up-dialog"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

const TOPUP_PRESETS_PHP = [5, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000]

interface BookingQuotePaymentPanelProps {
	appointmentId: string
	enabled?: boolean
	onPaid?: () => void
	/**
	 * When true, skip MeetingFeeBreakdownView — quote review already shows the
	 * client quotation (Platform fee / VAT) and a second breakdown confuses totals.
	 */
	hideFeeBreakdown?: boolean
}

/** Wallet-only quote settlement (top up when short). No AltPayNet checkout on the quote. */
export function BookingQuotePaymentPanel({
	appointmentId,
	enabled = true,
	onPaid,
	hideFeeBreakdown = false,
}: BookingQuotePaymentPanelProps) {
	const queryClient = useQueryClient()
	const [topUpOpen, setTopUpOpen] = React.useState(false)

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, { enabled })
	const walletQ = useWalletQuery(enabled)
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)
	const applyWallet = useApplyWalletToQuoteMutation()

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false
	const devSimulateEnabled = status?.devSimulateEnabled ?? false
	const walletBalancePhp = Math.max(
		0,
		Math.floor(walletQ.data?.availableBalancePhp ?? status?.reusableTokenCreditPhp ?? 0)
	)
	const balanceReady = walletQ.isSuccess || statusQ.isSuccess
	const totalFeePhp = status?.totalFeePhp ?? 0
	const amountDuePhp =
		typeof status?.amountDuePhp === "number" ? status.amountDuePhp : Math.max(0, totalFeePhp)
	const canPayWithWallet = balanceReady && amountDuePhp > 0 && walletBalancePhp >= amountDuePhp
	const shortfallPhp = Math.max(0, amountDuePhp - walletBalancePhp)
	const suggestedTopUpPhp = React.useMemo(() => {
		if (shortfallPhp <= 0) return 500
		return TOPUP_PRESETS_PHP.find(n => n >= shortfallPhp) ?? Math.max(5, shortfallPhp)
	}, [shortfallPhp])

	const refetchStatus = React.useCallback(async () => {
		await statusQ.refetch()
		void walletQ.refetch()
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
	}, [appointmentId, queryClient, statusQ, walletQ])

	React.useEffect(() => {
		if (!enabled || paid) return
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", event => {
			if (event.appointmentId !== appointmentId) return
			void refetchStatus()
		})
		const offUpdated = subscribeQlegalEvent("appointments:updated", event => {
			if (event.appointmentId !== appointmentId) return
			void refetchStatus()
		})
		const offWallet = subscribeQlegalEvent("wallet:topup-updated", () => {
			void walletQ.refetch()
			void statusQ.refetch()
		})
		return () => {
			offPayment()
			offUpdated()
			offWallet()
		}
	}, [appointmentId, enabled, paid, refetchStatus, statusQ, walletQ])

	const paidNotifiedRef = React.useRef(false)

	React.useEffect(() => {
		if (!paid) {
			paidNotifiedRef.current = false
			return
		}
		if (paidNotifiedRef.current) return
		paidNotifiedRef.current = true
		onPaid?.()
		if (status) {
			patchBookingQuotePaymentStatusCache(queryClient, appointmentId, {
				...status,
				paid: true,
				outstandingCancellationFeePhp: undefined,
				outstandingCancellationFeeCount: undefined,
				amountDuePhp: 0,
			})
		}
		void queryClient.invalidateQueries({
			predicate: q => JSON.stringify(q.queryKey).includes("getBookingQuotePaymentStatus"),
		})
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
		void queryClient.invalidateQueries({
			queryKey: api.documentReviewRequest.list.key(),
		})
		void walletQ.refetch()
	}, [appointmentId, onPaid, paid, queryClient, status, walletQ])

	if (statusQ.isLoading && !status) {
		return <p className="text-muted-foreground text-sm">Loading fee breakdown…</p>
	}
	if (statusQ.isError) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{getOrpcMutationErrorMessage(statusQ.error, "Could not load payment status.")}
			</p>
		)
	}

	if (paid) {
		const savedCreditPhp = status?.paidWithTokenCreditPhp ?? 0
		const paidWithSavedCredit = savedCreditPhp > 0

		return (
			<div className="space-y-3">
				<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						strokeWidth={2}
						className="text-emerald-600 dark:text-emerald-400"
					/>
					<AlertTitle className="text-emerald-800 dark:text-emerald-200">
						{paidWithSavedCredit ? (
							<>Wallet applied · {formatPhp(savedCreditPhp)}</>
						) : (
							<>Payment complete</>
						)}
					</AlertTitle>
					<AlertDescription>
						{paidWithSavedCredit ? (
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Your QLegal Wallet balance covered this quote.
							</p>
						) : null}
						<PaymentSettlementHint
							variant="quote"
							settlementStatus={status?.settlementStatus}
							settlementDueAt={status?.settlementDueAt}
							settledAt={status?.settledAt}
							className="text-muted-foreground text-left text-xs leading-relaxed"
						/>
						{!paidWithSavedCredit &&
						status?.settlementStatus !== "pending" &&
						status?.settlementStatus !== "settled" ? (
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Your appointment is confirmed.
							</p>
						) : null}
					</AlertDescription>
				</Alert>
			</div>
		)
	}

	return (
		<>
			<div className="space-y-3">
				{!hideFeeBreakdown && status?.breakdown ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
						<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
						{(status.outstandingCancellationFeePhp ?? 0) > 0 ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								+ {formatPhp(Number(status.outstandingCancellationFeePhp))} prior cancellation
								{(status.outstandingCancellationFeeCount ?? 0) > 1
									? ` fees (${status.outstandingCancellationFeeCount})`
									: " fee"}{" "}
								— added to this quote.
							</p>
						) : null}
						{totalFeePhp > 0 ? (
							<p className="text-foreground text-sm font-medium">
								Total due: {formatPhp(amountDuePhp)}
							</p>
						) : null}
					</div>
				) : null}

				{hideFeeBreakdown && (status?.outstandingCancellationFeePhp ?? 0) > 0 ? (
					<p className="text-muted-foreground text-xs leading-relaxed">
						+ {formatPhp(Number(status?.outstandingCancellationFeePhp))} prior cancellation
						{(status?.outstandingCancellationFeeCount ?? 0) > 1
							? ` fees (${status?.outstandingCancellationFeeCount})`
							: " fee"}{" "}
						— added to this quote.
					</p>
				) : null}

				{hideFeeBreakdown && amountDuePhp > 0 ? (
					<div className="border-primary/30 bg-primary/10 rounded-xl border px-3 py-2.5">
						<p className="text-sm font-medium">Total due: {formatPhp(amountDuePhp)}</p>
						<p className="text-muted-foreground mt-0.5 text-xs">
							Wallet available {formatPhp(walletBalancePhp)}
						</p>
					</div>
				) : (
					<p className="text-muted-foreground text-xs">
						Wallet available {formatPhp(walletBalancePhp)}
					</p>
				)}

				{!balanceReady && (walletQ.isLoading || statusQ.isLoading) ? (
					<p className="text-muted-foreground text-xs">Loading wallet balance…</p>
				) : null}

				{canPayWithWallet ? (
					<Button
						type="button"
						className="w-full"
						disabled={applyWallet.isPending}
						onClick={() => {
							void applyWallet.mutateAsync(appointmentId).then(
								result => {
									void walletQ.refetch()
									void statusQ.refetch()
									if (result?.fullyCovered) onPaid?.()
								},
								e =>
									toast.error(getOrpcMutationErrorMessage(e, "Could not pay with wallet."))
							)
						}}
					>
						{applyWallet.isPending
							? "Paying…"
							: `Pay with wallet · ${formatPhp(amountDuePhp)}`}
					</Button>
				) : null}

				{!canPayWithWallet && amountDuePhp > 0 && balanceReady ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">
							{walletBalancePhp <= 0
								? `You need ${formatPhp(amountDuePhp)} in your wallet to confirm this quote.`
								: `Short by ${formatPhp(shortfallPhp)}. Top up your wallet, then pay from balance.`}
						</p>
						<Button type="button" className="w-full" onClick={() => setTopUpOpen(true)}>
							Top up wallet
						</Button>
					</div>
				) : null}

				{applyWallet.isError ? (
					<p className="text-destructive text-xs" role="alert">
						{getOrpcMutationErrorMessage(applyWallet.error, "Could not pay with wallet.")}
					</p>
				) : null}

				{devSimulateEnabled ? (
					<div className="space-y-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 p-3">
						<p className="text-muted-foreground text-xs">
							Dev mode (REN only): skip wallet and confirm this booking quote for local testing.
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="w-full"
							disabled={simulatePayment.isPending}
							onClick={() => simulatePayment.mutate()}
						>
							{simulatePayment.isPending ? "Confirming…" : "Skip payment (dev)"}
						</Button>
						{simulatePayment.isError ? (
							<p className="text-destructive text-xs" role="alert">
								{getOrpcMutationErrorMessage(simulatePayment.error, "Could not simulate payment.")}
							</p>
						) : null}
					</div>
				) : null}
			</div>

			<WalletTopUpDialog
				open={topUpOpen}
				onOpenChange={setTopUpOpen}
				initialAmountPhp={suggestedTopUpPhp}
				onPaid={() => {
					toast.success("Wallet topped up")
					void walletQ.refetch()
					void statusQ.refetch()
					setTopUpOpen(false)
				}}
			/>
		</>
	)
}
