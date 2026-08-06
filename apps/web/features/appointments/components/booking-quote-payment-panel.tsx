"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	clearStoredTlpeCheckoutTransactionId,
	resolveTlpeTransactionIdForAppointment,
	storeTlpeCheckoutTransactionId,
} from "@/core/lib/tlpe-transaction-id"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	patchBookingQuotePaymentStatusCache,
	useBookingQuotePaymentBrandsQuery,
	useBookingQuotePaymentStatusQuery,
	useCreateBookingQuotePaymentMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useSimulateMeetingPaymentMutation } from "@/features/appointments/api/meeting.hooks"
import {
	useApplyTokensToQuoteMutation,
	useRemoveTokensFromQuoteMutation,
} from "@/features/tokens/api/tokens.hooks"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"
import { VisaClickToPayCheckout } from "@/features/payments/components/visa-click-to-pay-checkout"
import { isVisaClickToPayBrand } from "@/features/payments/lib/visa-click-to-pay-brand"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

interface BookingQuotePaymentPanelProps {
	appointmentId: string
	enabled?: boolean
	onPaid?: () => void
}

export function BookingQuotePaymentPanel({
	appointmentId,
	enabled = true,
	onPaid,
}: BookingQuotePaymentPanelProps) {
	const queryClient = useQueryClient()
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		/** Preview MDR for the selected brand; backend still prefers the in-flight checkout brand. */
		paymentOptionCode: selectedBrandLabel || undefined,
	})
	const createPayment = useCreateBookingQuotePaymentMutation(appointmentId)
	const applyTokens = useApplyTokensToQuoteMutation()
	const removeTokens = useRemoveTokensFromQuoteMutation()
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false
	const devSimulateEnabled = status?.devSimulateEnabled ?? false
	const activeCheckoutBrand = status?.selectedPaymentBrand ?? null
	const hasActiveCheckout = Boolean(status?.checkoutUrl?.trim() || status?.qrCode?.trim())

	const syncedCheckoutBrandRef = React.useRef(false)
	React.useEffect(() => {
		syncedCheckoutBrandRef.current = false
	}, [appointmentId])
	React.useEffect(() => {
		if (paid || syncedCheckoutBrandRef.current || createPayment.isPending) return
		if (!activeCheckoutBrand || !hasActiveCheckout) return
		syncedCheckoutBrandRef.current = true
		setSelectedBrandLabel(prev => (prev === activeCheckoutBrand ? prev : activeCheckoutBrand))
	}, [activeCheckoutBrand, createPayment.isPending, hasActiveCheckout, paid])

	const brandsQ = useBookingQuotePaymentBrandsQuery(appointmentId, {
		enabled: enabled && statusQ.isSuccess && !paid && !devSimulateEnabled,
	})
	const brands = brandsQ.data?.brands
	const brandsErrorMessage = brandsQ.isError
		? getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")
		: null

	React.useEffect(() => {
		if (!enabled) {
			setSelectedBrandLabel("")
		}
	}, [enabled])

	React.useEffect(() => {
		if (!brands?.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	const refetchStatus = React.useCallback(async () => {
		const tlpeTransactionId = resolveTlpeTransactionIdForAppointment(appointmentId)
		if (tlpeTransactionId) {
			const input = {
				id: appointmentId,
				...(selectedBrandLabel ? { paymentOptionCode: selectedBrandLabel } : {}),
				tlpeTransactionId,
				syncFromRemote: true,
			}
			const data = (await queryClient.fetchQuery({
				...api.appointment.getBookingQuotePaymentStatus.queryOptions({ input }),
			})) as BookingQuotePaymentStatus
			patchBookingQuotePaymentStatusCache(queryClient, appointmentId, data)
		} else {
			await statusQ.refetch()
		}
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
	}, [appointmentId, queryClient, selectedBrandLabel, statusQ])

	useRefetchOnPaymentReturn(() => void refetchStatus(), enabled && !paid)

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
		return () => {
			offPayment()
			offUpdated()
		}
	}, [appointmentId, enabled, paid, refetchStatus])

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
	}, [appointmentId, onPaid, paid, queryClient, status])

	const selectedBrand = React.useMemo(
		() => brands?.find(brand => brand.label === selectedBrandLabel) ?? null,
		[brands, selectedBrandLabel]
	)
	const visaClickToPaySelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	/**
	 * Never tie auto-checkout to isRefetching — that caused enabled/disabled flapping.
	 */
	const useLiveCheckout =
		enabled &&
		!paid &&
		!devSimulateEnabled &&
		Boolean(brands?.length) &&
		!visaClickToPaySelected &&
		!applyTokens.isPending &&
		!removeTokens.isPending

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: useLiveCheckout,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment,
	})

	React.useEffect(() => {
		if (!enabled || paid) return
		storeTlpeCheckoutTransactionId(appointmentId, paymentUrl || status?.checkoutUrl || null)
	}, [appointmentId, enabled, paid, paymentUrl, status?.checkoutUrl])

	React.useEffect(() => {
		if (!paid) return
		clearStoredTlpeCheckoutTransactionId(appointmentId)
	}, [appointmentId, paid])

	if (statusQ.isLoading && !status) {
		return <p className="text-muted-foreground text-sm">Loading fee breakdown…</p>
	}
	if (statusQ.isError) {
		const statusErrorMessage = getOrpcMutationErrorMessage(
			statusQ.error,
			"Could not load payment status."
		)
		return (
			<p className="text-destructive text-sm" role="alert">
				{statusErrorMessage}
			</p>
		)
	}

	const activeBrandLabel = status?.selectedPaymentBrand ?? null
	const reusableCreditPhp = status?.reusablePaymentCreditPhp ?? 0
	const tokenAppliedPhp = Math.max(0, Math.floor(status?.walletAppliedPhp ?? 0))
	const totalFeePhp = status?.totalFeePhp ?? 0
	const amountDuePhp =
		typeof status?.amountDuePhp === "number"
			? status.amountDuePhp
			: Math.max(0, totalFeePhp - tokenAppliedPhp)
	const creditCoversQuote = reusableCreditPhp > 0 && reusableCreditPhp >= totalFeePhp
	const creditPartial = reusableCreditPhp > 0 && reusableCreditPhp < totalFeePhp
	const remainingAfterCredit = Math.max(0, totalFeePhp - reusableCreditPhp)
	const showAppliedCredit = tokenAppliedPhp > 0 && !paid && amountDuePhp > 0
	const showCreditOffer = !paid && tokenAppliedPhp <= 0 && reusableCreditPhp > 0 && totalFeePhp > 0
	const creditBusy = applyTokens.isPending || removeTokens.isPending || createPayment.isPending

	function handleApplyTokens() {
		if (creditBusy) return
		applyTokens.mutate(appointmentId, {
			onSuccess: result => {
				if (result?.fullyCovered || result?.remainingDuePhp === 0) {
					toast.success("Token credit applied — your booking is confirmed")
					onPaid?.()
				} else {
					toast.success(
						`Applied ₱${Number(result?.appliedPhp ?? 0).toLocaleString("en-PH")} in token credit — pay the remaining difference`
					)
				}
			},
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not apply token credit"))
			},
		})
	}

	function handleRemoveTokens() {
		if (creditBusy) return
		removeTokens.mutate(appointmentId, {
			onSuccess: result => {
				toast.success(
					`Removed ₱${Number(result?.restoredPhp ?? 0).toLocaleString("en-PH")} token credit from this quote`
				)
			},
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not remove token credit"))
			},
		})
	}

	if (paid) {
		const savedCreditPhp = status?.paidWithSavedPaymentCreditPhp ?? 0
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
							<>Saved payment applied · ₱{savedCreditPhp.toLocaleString("en-PH")}</>
						) : (
							<>Payment complete{activeBrandLabel ? ` · ${activeBrandLabel}` : ""}</>
						)}
					</AlertTitle>
					<AlertDescription>
						{paidWithSavedCredit ? (
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Your saved balance from a cancelled booking covered this quote. No new checkout was
								required.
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
		<div className="space-y-3">
			{showAppliedCredit ? (
				<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
					<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
					<AlertTitle className="text-sky-900 dark:text-sky-100">Token credit applied</AlertTitle>
					<AlertDescription className="space-y-3">
						<p className="text-muted-foreground text-left text-xs leading-relaxed">
							₱{tokenAppliedPhp.toLocaleString("en-PH")} in token credit is applied. Pay the remaining
							₱{amountDuePhp.toLocaleString("en-PH")} below to confirm.
						</p>
						<Button
							type="button"
							size="sm"
							variant="outline"
							className="w-full sm:w-auto"
							onClick={handleRemoveTokens}
							disabled={creditBusy}
						>
							{removeTokens.isPending ? "Removing…" : "Don't use tokens"}
						</Button>
					</AlertDescription>
				</Alert>
			) : showCreditOffer ? (
				<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
					<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
					<AlertTitle className="text-sky-900 dark:text-sky-100">Token credit</AlertTitle>
					<AlertDescription className="space-y-3">
						<p className="text-muted-foreground text-left text-xs leading-relaxed">
							You have ₱{reusableCreditPhp.toLocaleString("en-PH")} in token credit.
							{creditCoversQuote
								? " Apply it to cover this quote with no new checkout, or pick a payment method — credit is applied automatically when checkout starts."
								: creditPartial
									? ` Apply it now, or pick a payment method to auto-apply credit and pay the remaining ₱${remainingAfterCredit.toLocaleString("en-PH")} online.`
									: null}
						</p>
						<div className="flex flex-wrap gap-2">
							<Button
								type="button"
								size="sm"
								className="w-full sm:w-auto"
								onClick={handleApplyTokens}
								disabled={creditBusy}
							>
								{applyTokens.isPending ? "Applying…" : "Apply token credit"}
							</Button>
							<p className="text-muted-foreground self-center text-xs">
								Or skip and pay the full amount with a payment method below.
							</p>
						</div>
					</AlertDescription>
				</Alert>
			) : null}

			{status?.breakdown ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
					{(status.outstandingCancellationFeePhp ?? 0) > 0 ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							+ ₱{Number(status.outstandingCancellationFeePhp).toLocaleString("en-PH")} prior
							cancellation
							{(status.outstandingCancellationFeeCount ?? 0) > 1
								? ` fees (${status.outstandingCancellationFeeCount})`
								: " fee"}{" "}
							— added to this quote (no MDR/VAT on this line).
						</p>
					) : null}
					{totalFeePhp > 0 ? (
						<p className="text-foreground text-sm font-medium">
							Total due: ₱{amountDuePhp.toLocaleString("en-PH")}
							{tokenAppliedPhp > 0
								? ` (₱${totalFeePhp.toLocaleString("en-PH")} − ₱${tokenAppliedPhp.toLocaleString("en-PH")} token credit)`
								: ""}
						</p>
					) : null}
				</div>
			) : null}

			{devSimulateEnabled ? (
				<div className="space-y-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 p-3">
					<p className="text-muted-foreground text-xs">
						Dev mode (REN only): skip AltPayNet and confirm this booking quote for local testing.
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

			{!devSimulateEnabled && brandsQ.isLoading ? (
				<p className="text-muted-foreground text-xs">Loading payment options…</p>
			) : !devSimulateEnabled && brandsQ.isError ? (
				<p className="text-destructive text-xs" role="alert">
					{brandsErrorMessage}
				</p>
			) : !devSimulateEnabled && brands && brands.length > 0 ? (
				<MeetingPaymentBrandPicker
					key={appointmentId}
					brands={brands}
					selectedLabel={selectedBrandLabel}
					onSelect={setSelectedBrandLabel}
					disabled={preparing || creditBusy}
				/>
			) : null}

			{!devSimulateEnabled && preparing ? (
				<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
			) : null}

			{!devSimulateEnabled && checkoutError ? (
				<p className="text-destructive text-center text-xs" role="alert">
					{checkoutError}
				</p>
			) : null}

			{!devSimulateEnabled && visaClickToPaySelected ? (
				<VisaClickToPayCheckout
					appointmentId={appointmentId}
					paymentStatus={status}
					onPaid={onPaid}
				/>
			) : null}

			{!devSimulateEnabled && !visaClickToPaySelected && linkReady && paymentUrl ? (
				<MeetingPaymentLinkDisplay
					paymentUrl={paymentUrl}
					brandLabel={activeBrandLabel ?? selectedBrandLabel}
				/>
			) : null}
		</div>
	)
}
