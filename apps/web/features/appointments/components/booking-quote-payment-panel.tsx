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
	const [statusPreviewBrand, setStatusPreviewBrand] = React.useState<string | undefined>(undefined)

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		paymentOptionCode: statusPreviewBrand,
	})
	const createPayment = useCreateBookingQuotePaymentMutation(appointmentId)
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false
	const devSimulateEnabled = status?.devSimulateEnabled ?? false
	const activeCheckoutBrand = status?.selectedPaymentBrand ?? null
	const hasActiveCheckout = Boolean(status?.checkoutUrl?.trim() || status?.qrCode?.trim())
	const remoteSyncPending = status?.remoteSyncPending ?? false

	React.useEffect(() => {
		if (paid) {
			setStatusPreviewBrand(undefined)
			return
		}
		if (hasActiveCheckout) {
			setStatusPreviewBrand(undefined)
			return
		}
		setStatusPreviewBrand(selectedBrandLabel || undefined)
	}, [hasActiveCheckout, paid, selectedBrandLabel])

	// Restore the in-flight brand only when reopening an existing checkout — never while preparing.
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

	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])
	const brandsErrorMessage = brandsQ.isError
		? getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")
		: null

	React.useEffect(() => {
		if (!enabled) {
			setSelectedBrandLabel("")
		}
	}, [enabled])

	React.useEffect(() => {
		if (!brands.length) return
		setSelectedBrandLabel(prev => {
			if (prev && brands.some(b => b.label === prev)) return prev
			return defaultPaymentBrandLabel(brands)
		})
	}, [brands])

	const refetchStatus = React.useCallback(async () => {
		const tlpeTransactionId = resolveTlpeTransactionIdForAppointment(appointmentId)
		const input = {
			id: appointmentId,
			...(statusPreviewBrand ? { paymentOptionCode: statusPreviewBrand } : {}),
			...(tlpeTransactionId ? { tlpeTransactionId } : {}),
			...(tlpeTransactionId || remoteSyncPending ? { syncFromRemote: true } : {}),
		}
		const data = (await queryClient.fetchQuery({
			...api.appointment.getBookingQuotePaymentStatus.queryOptions({ input }),
		})) as BookingQuotePaymentStatus
		patchBookingQuotePaymentStatusCache(queryClient, appointmentId, data)
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
	}, [appointmentId, queryClient, remoteSyncPending, statusPreviewBrand])

	const triggerStatusRefetch = React.useCallback(() => {
		void refetchStatus()
	}, [refetchStatus])

	useRefetchOnPaymentReturn(triggerStatusRefetch, enabled && !paid)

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
		void queryClient.invalidateQueries({
			queryKey: api.appointment.getBookingQuotePaymentStatus.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({
			queryKey: api.documentReviewRequest.list.key(),
		})
	}, [appointmentId, onPaid, paid, queryClient])

	const selectedBrand = React.useMemo(
		() => brands.find(brand => brand.label === selectedBrandLabel) ?? null,
		[brands, selectedBrandLabel]
	)
	const visaClickToPaySelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	const confirmingPayment =
		!paid && (remoteSyncPending || (hasActiveCheckout && statusQ.isRefetching))

	const useLiveCheckout =
		enabled &&
		!paid &&
		!devSimulateEnabled &&
		brands.length > 0 &&
		!visaClickToPaySelected &&
		!confirmingPayment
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

	if (statusQ.isLoading) {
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
	const creditCoversQuote = reusableCreditPhp > 0 && reusableCreditPhp >= (status?.totalFeePhp ?? 0)

	function handleApplySavedPayment() {
		if (createPayment.isPending) return
		createPayment.mutate(undefined, {
			onSuccess: () => {
				toast.success("Saved payment applied — your booking is confirmed")
				onPaid?.()
			},
			onError: err => {
				toast.error(getOrpcMutationErrorMessage(err, "Could not apply saved payment"))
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
			{creditCoversQuote ? (
				<Alert className="border-sky-200 bg-sky-50/80 dark:border-sky-900 dark:bg-sky-950/30">
					<HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="text-sky-600" />
					<AlertTitle className="text-sky-900 dark:text-sky-100">Saved payment on hold</AlertTitle>
					<AlertDescription className="space-y-3">
						<p className="text-muted-foreground text-left text-xs leading-relaxed">
							You have ₱{reusableCreditPhp.toLocaleString("en-PH")} from a previous booking that
							your notary cancelled. It is still on hold (T+3) and covers this quote — no new
							checkout needed.
						</p>
						<Button
							type="button"
							size="sm"
							className="w-full sm:w-auto"
							onClick={handleApplySavedPayment}
							disabled={createPayment.isPending}
						>
							{createPayment.isPending ? "Applying…" : "Apply saved payment"}
						</Button>
					</AlertDescription>
				</Alert>
			) : null}

			{status?.breakdown ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
					<MeetingFeeBreakdownView breakdown={status.breakdown} className="w-full" />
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
			) : !devSimulateEnabled && brands.length > 0 ? (
				<MeetingPaymentBrandPicker
					brands={brands}
					selectedLabel={selectedBrandLabel}
					onSelect={setSelectedBrandLabel}
					disabled={preparing}
					defaultOpen={!linkReady}
				/>
			) : null}

			{!devSimulateEnabled && preparing ? (
				<p className="text-muted-foreground text-center text-xs">Preparing checkout…</p>
			) : null}

			{!devSimulateEnabled && confirmingPayment ? (
				<p className="text-muted-foreground text-center text-xs">
					Confirming payment with AltPayNet…
				</p>
			) : null}

			{!devSimulateEnabled && hasActiveCheckout && !confirmingPayment ? (
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="mx-auto w-full text-xs"
					onClick={() => void refetchStatus()}
				>
					Already paid? Refresh status
				</Button>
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
