"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useTlpeSavedCardsQuery } from "@/features/tlpe-saved-cards/api/tlpe-saved-cards.hooks"
import { SavedCardPaymentPicker } from "@/features/tlpe-saved-cards/components/saved-cards-manager"
import { useAutoSavedCardCharge } from "@/features/tlpe-saved-cards/hooks/use-auto-saved-card-charge"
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

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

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
	const [selectedSavedCardId, setSelectedSavedCardId] = React.useState("")
	const usingSavedCard = Boolean(selectedSavedCardId)

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		paymentOptionCode: selectedBrandLabel || undefined,
	})
	const createPayment = useCreateBookingQuotePaymentMutation(appointmentId)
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
		if (!enabled) setSelectedBrandLabel("")
	}, [enabled])

	React.useEffect(() => {
		if (!brands?.length || usingSavedCard) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands, usingSavedCard])

	const savedCardsQ = useTlpeSavedCardsQuery(enabled && !paid && !devSimulateEnabled)
	const savedCards = React.useMemo(
		() => (savedCardsQ.data?.cards ?? []).filter((c: { status: string }) => c.status === "active"),
		[savedCardsQ.data?.cards]
	)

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

	const useLiveCheckout =
		enabled &&
		!paid &&
		!devSimulateEnabled &&
		Boolean(brands?.length) &&
		!visaClickToPaySelected &&
		!usingSavedCard

	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: useLiveCheckout,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment,
	})

	const savedChargeStarted =
		usingSavedCard &&
		(status?.status === "processing" || status?.status === "succeeded") &&
		!status?.checkoutUrl?.trim()

	const { preparing: preparingSavedCharge, chargeError } = useAutoSavedCardCharge({
		enabled: enabled && !paid && !devSimulateEnabled && usingSavedCard,
		savedCardId: selectedSavedCardId,
		paid,
		chargeAlreadyStarted: savedChargeStarted,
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
		return (
			<p className="text-destructive text-sm" role="alert">
				{getOrpcMutationErrorMessage(statusQ.error, "Could not load payment status.")}
			</p>
		)
	}

	const activeBrandLabel = status?.selectedPaymentBrand ?? null
	const totalFeePhp = status?.totalFeePhp ?? 0
	const amountDuePhp =
		typeof status?.amountDuePhp === "number" ? status.amountDuePhp : Math.max(0, totalFeePhp)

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
							<>Saved payment applied · {formatPhp(savedCreditPhp)}</>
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
			{status?.breakdown ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
					{(status.outstandingCancellationFeePhp ?? 0) > 0 ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							+ {formatPhp(Number(status.outstandingCancellationFeePhp))} prior cancellation
							{(status.outstandingCancellationFeeCount ?? 0) > 1
								? ` fees (${status.outstandingCancellationFeeCount})`
								: " fee"}{" "}
							— added to this quote (no MDR/VAT on this line).
						</p>
					) : null}
					{totalFeePhp > 0 ? (
						<p className="text-foreground text-sm font-medium">
							Total due: {formatPhp(amountDuePhp)}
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
			) : !devSimulateEnabled ? (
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
					{brands && brands.length > 0 ? (
						<MeetingPaymentBrandPicker
							key={appointmentId}
							brands={brands}
							selectedLabel={usingSavedCard ? "" : selectedBrandLabel}
							onSelect={label => {
								setSelectedBrandLabel(label)
								setSelectedSavedCardId("")
							}}
							disabled={preparing || preparingSavedCharge || visaClickToPaySelected}
						/>
					) : null}
				</div>
			) : null}

			{!devSimulateEnabled && preparing && !usingSavedCard ? (
				<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
			) : null}

			{!devSimulateEnabled && (preparingSavedCharge || savedChargeStarted) && !paid ? (
				<p className="text-muted-foreground text-center text-xs">
					Charging saved card… confirmation usually arrives within a couple of minutes.
				</p>
			) : null}

			{!devSimulateEnabled && checkoutError && !usingSavedCard ? (
				<p className="text-destructive text-center text-xs" role="alert">
					{checkoutError}
				</p>
			) : null}

			{!devSimulateEnabled && chargeError && usingSavedCard ? (
				<p className="text-destructive text-center text-xs" role="alert">
					{chargeError}
				</p>
			) : null}

			{!devSimulateEnabled && visaClickToPaySelected ? (
				<VisaClickToPayCheckout
					appointmentId={appointmentId}
					paymentStatus={status}
					onPaid={onPaid}
				/>
			) : null}

			{!devSimulateEnabled &&
			!visaClickToPaySelected &&
			!usingSavedCard &&
			linkReady &&
			paymentUrl ? (
				<MeetingPaymentLinkDisplay
					paymentUrl={paymentUrl}
					brandLabel={activeBrandLabel ?? selectedBrandLabel}
				/>
			) : null}
		</div>
	)
}
