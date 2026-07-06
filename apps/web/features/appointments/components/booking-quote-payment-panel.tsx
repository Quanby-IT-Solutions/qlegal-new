"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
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

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		paymentOptionCode: selectedBrandLabel || undefined,
	})
	const createPayment = useCreateBookingQuotePaymentMutation(appointmentId)
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false
	const devSimulateEnabled = status?.devSimulateEnabled ?? false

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

	const refetchStatus = React.useCallback(() => {
		void statusQ.refetch()
	}, [statusQ])

	useRefetchOnPaymentReturn(refetchStatus, enabled && !paid)

	React.useEffect(() => {
		if (!enabled || paid) return
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", event => {
			if (event.appointmentId !== appointmentId) return
			refetchStatus()
		})
		const offUpdated = subscribeQlegalEvent("appointments:updated", event => {
			if (event.appointmentId !== appointmentId) return
			refetchStatus()
		})
		return () => {
			offPayment()
			offUpdated()
		}
	}, [appointmentId, enabled, paid, refetchStatus])

	React.useEffect(() => {
		if (!paid) return
		void queryClient.invalidateQueries({
			queryKey: api.appointment.getBookingQuotePaymentStatus.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries()
		onPaid?.()
	}, [appointmentId, onPaid, paid, queryClient])

	const selectedBrand = React.useMemo(
		() => brands.find(brand => brand.label === selectedBrandLabel) ?? null,
		[brands, selectedBrandLabel]
	)
	const visaClickToPaySelected = selectedBrand ? isVisaClickToPayBrand(selectedBrand) : false

	const useLiveCheckout =
		enabled && !paid && !devSimulateEnabled && brands.length > 0 && !visaClickToPaySelected
	const { paymentUrl, linkReady, preparing, checkoutError } = useAutoTlpePaymentLink({
		enabled: useLiveCheckout,
		selectedBrandLabel,
		paymentStatus: status,
		createPayment,
	})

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

	if (paid) {
		const maybeSettlement = (status ?? {}) as Record<string, unknown>
		const settlementStatus =
			maybeSettlement.settlementStatus === "pending" ||
			maybeSettlement.settlementStatus === "settled" ||
			maybeSettlement.settlementStatus === "not_applicable"
				? maybeSettlement.settlementStatus
				: null
		const settlementDueAt =
			typeof maybeSettlement.settlementDueAt === "string" ? maybeSettlement.settlementDueAt : null
		const settledAt =
			typeof maybeSettlement.settledAt === "string" ? maybeSettlement.settledAt : null

		return (
			<div className="space-y-2">
				<p className="text-center text-sm font-medium text-emerald-600">
					Payment complete{activeBrandLabel ? ` · ${activeBrandLabel}` : ""}
				</p>
				<PaymentSettlementHint
					settlementStatus={settlementStatus}
					settlementDueAt={settlementDueAt}
					settledAt={settledAt}
				/>
			</div>
		)
	}

	return (
		<div className="space-y-3">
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
							{getOrpcMutationErrorMessage(
								simulatePayment.error,
								"Could not simulate payment."
							)}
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
