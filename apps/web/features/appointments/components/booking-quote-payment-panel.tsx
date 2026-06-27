"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAutoTlpePaymentLink } from "@/core/hooks/use-auto-tlpe-payment-link"
import { useRefetchOnPaymentReturn } from "@/core/hooks/use-refetch-on-payment-return"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { Button } from "@/core/components/ui/button"
import {
	useBookingQuotePaymentBrandsQuery,
	useBookingQuotePaymentStatusQuery,
	useCreateBookingQuotePaymentMutation,
	useSimulateBookingQuotePaymentMutation,
} from "@/features/appointments/api/appointments.hooks"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import {
	defaultPaymentBrandLabel,
	MeetingPaymentBrandPicker,
	MeetingPaymentLinkDisplay,
} from "@/features/appointments/components/meeting/meeting-payment-panel"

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
	const brandsQ = useBookingQuotePaymentBrandsQuery(appointmentId, { enabled })
	const createPayment = useCreateBookingQuotePaymentMutation(appointmentId)
	const simulatePayment = useSimulateBookingQuotePaymentMutation(appointmentId)

	const brands = React.useMemo(() => brandsQ.data?.brands ?? [], [brandsQ.data?.brands])
	const [selectedBrandLabel, setSelectedBrandLabel] = React.useState("")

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

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, {
		enabled,
		paymentOptionCode: selectedBrandLabel || undefined,
	})

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false
	const devSimulateEnabled = status?.devSimulateEnabled ?? false
	const brandsErrorMessage = brandsQ.isError
		? getOrpcMutationErrorMessage(brandsQ.error, "Could not load payment methods.")
		: null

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

	const useLiveCheckout = enabled && !paid && brands.length > 0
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
		return (
			<p className="text-destructive text-sm" role="alert">
				Could not load payment status.
			</p>
		)
	}

	const activeBrandLabel = status?.selectedPaymentBrand ?? null

	if (paid) {
		return (
			<p className="text-center text-sm font-medium text-emerald-600">
				Payment complete{activeBrandLabel ? ` · ${activeBrandLabel}` : ""}
			</p>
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

			{brandsQ.isLoading ? (
				<p className="text-muted-foreground text-xs">Loading payment options…</p>
			) : brandsQ.isError ? (
				<p className="text-destructive text-xs" role="alert">
					{brandsErrorMessage}
				</p>
			) : brands.length > 0 ? (
				<MeetingPaymentBrandPicker
					brands={brands}
					selectedLabel={selectedBrandLabel}
					onSelect={setSelectedBrandLabel}
					disabled={preparing}
					defaultOpen={!linkReady}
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

			{linkReady && paymentUrl ? (
				<MeetingPaymentLinkDisplay
					paymentUrl={paymentUrl}
					brandLabel={activeBrandLabel ?? selectedBrandLabel}
				/>
			) : null}

			{devSimulateEnabled ? (
				<div className="space-y-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 p-3">
					<p className="text-muted-foreground text-xs">
						Dev mode: skip the payment gateway and confirm this booking for local testing.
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
		</div>
	)
}
