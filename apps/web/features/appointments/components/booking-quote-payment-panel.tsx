"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"

import type { BookingQuotePaymentStatus } from "@repo/contracts"

import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	patchBookingQuotePaymentStatusCache,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useSimulateMeetingPaymentMutation } from "@/features/appointments/api/meeting.hooks"
import { EinvoicePaymentStatus } from "@/features/appointments/components/einvoice-payment-status"
import { ExternalPaymentPanel } from "@/features/appointments/components/external-payment-panel"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"

import { PaymongoCardMethodLabel } from "./paymongo-card-brands"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

interface BookingQuotePaymentPanelProps {
	isConsultation?: boolean
	appointmentId: string
	enabled?: boolean
	onPaid?: () => void
	/**
	 * When true, skip MeetingFeeBreakdownView — quote review already shows the
	 * client quotation (Platform fee / VAT) and a second breakdown confuses totals.
	 */
	hideFeeBreakdown?: boolean
	/** Mobile quote sheet footer slot for the external-proof Submit button. */
	submitContainer?: HTMLElement | null
}

/**
 * Quote settlement through the e-Snapped e-invoice, or directly to the ENP (GCash, Maya,
 * bank transfer) with a client-uploaded proof the ENP confirms. Wallet credit (from cancellations) is
 * applied automatically by the server and shown here read-only.
 */
export function BookingQuotePaymentPanel({
	isConsultation = false,
	appointmentId,
	enabled = true,
	onPaid,
	hideFeeBreakdown = false,
	submitContainer,
}: BookingQuotePaymentPanelProps) {
	const queryClient = useQueryClient()

	const statusQ = useBookingQuotePaymentStatusQuery(appointmentId, { enabled })
	const simulatePayment = useSimulateMeetingPaymentMutation(appointmentId)

	const status = statusQ.data as BookingQuotePaymentStatus | undefined
	const paid = status?.paid ?? false
	const externalPayment = status?.externalPayment ?? null
	const checkoutUrl = status?.checkoutUrl?.trim() || ""
	const paymongoMode =
		!externalPayment &&
		(status?.paymentProvider === "paymongo" || Boolean(checkoutUrl)) &&
		!status?.einvoice?.paymentUrl
	const einvoiceMode =
		!externalPayment &&
		!paymongoMode &&
		Boolean(status?.einvoiceEnabled || status?.einvoice?.paymentUrl)
	const devSimulateEnabled = status?.devSimulateEnabled ?? false
	const totalFeePhp = status?.totalFeePhp ?? 0
	const amountDuePhp =
		typeof status?.amountDuePhp === "number" ? status.amountDuePhp : Math.max(0, totalFeePhp)
	const refetchStatus = React.useCallback(async () => {
		/** Force remote sync (PayMongo retrieve) — poll alone only re-reads DB if webhook missed. */
		const data = (await queryClient.fetchQuery({
			...api.appointment.getBookingQuotePaymentStatus.queryOptions({
				input: { id: appointmentId, syncFromRemote: true },
			}),
			queryFn: async () =>
				(orpcClient as any).appointment.getBookingQuotePaymentStatus({
					id: appointmentId,
					syncFromRemote: true,
				}) as Promise<BookingQuotePaymentStatus>,
			staleTime: 0,
		})) as BookingQuotePaymentStatus
		patchBookingQuotePaymentStatusCache(queryClient, appointmentId, data)
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
	}, [appointmentId, queryClient])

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

	if (!status && !statusQ.isError) {
		return <p className="text-muted-foreground text-sm">Preparing payment…</p>
	}
	if (statusQ.isError) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{getOrpcMutationErrorMessage(statusQ.error, "Could not load payment status.")}
			</p>
		)
	}

	if (paid) {
		const paidInvoiceRef = status?.einvoice?.referenceNo
		const paidExternalRef = externalPayment?.referenceNo

		return (
			<div className="space-y-3">
				<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						strokeWidth={2}
						className="text-emerald-600 dark:text-emerald-400"
					/>
					<AlertTitle className="text-emerald-800 dark:text-emerald-200">
						Payment complete
					</AlertTitle>
					<AlertDescription>
						{paidInvoiceRef ? (
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Paid through e-invoice {paidInvoiceRef}.
							</p>
						) : null}
						{externalPayment ? (
							<p className="text-muted-foreground text-left text-xs leading-relaxed">
								Your notary confirmed your direct payment
								{paidExternalRef ? ` (reference ${paidExternalRef})` : ""}.
							</p>
						) : null}
						<PaymentSettlementHint
							variant="quote"
							settlementStatus={status?.settlementStatus}
							settlementDueAt={status?.settlementDueAt}
							settledAt={status?.settledAt}
							className="text-muted-foreground text-left text-xs leading-relaxed"
						/>
						{status?.settlementStatus !== "pending" && status?.settlementStatus !== "settled" ? (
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
			{!hideFeeBreakdown && status?.breakdown ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs font-medium">Fee breakdown</p>
					<MeetingFeeBreakdownView
						breakdown={status.breakdown}
						isConsultation={isConsultation}
						className="w-full"
					/>
				</div>
			) : null}

			{totalFeePhp > 0 && !hideFeeBreakdown ? (
				<p className="text-foreground text-sm font-medium">Total due: {formatPhp(amountDuePhp)}</p>
			) : null}

			{externalPayment ? (
				<ExternalPaymentPanel
					appointmentId={appointmentId}
					summary={externalPayment}
					amountDuePhp={amountDuePhp}
					submitContainer={submitContainer}
				/>
			) : paymongoMode ? (
				<div className="space-y-3 rounded-lg border p-3">
					<p className="text-sm font-medium">Payment method</p>
					<div className="border-foreground/15 space-y-2 rounded-md border px-3 py-2.5">
						<PaymongoCardMethodLabel
							title="Card or QR Ph"
							subtitle={`Visa · Mastercard · JCB or QR Ph via PayMongo. Amount due: ${formatPhp(amountDuePhp)}.`}
						/>
					</div>
					{checkoutUrl ? (
						<a
							href={checkoutUrl}
							target="_blank"
							rel="noopener noreferrer"
							className={cn(buttonVariants(), "w-full sm:w-auto")}
						>
							Pay with PayMongo
						</a>
					) : (
						<p className="text-muted-foreground text-xs">Preparing PayMongo checkout…</p>
					)}
					<p className="text-muted-foreground text-xs leading-relaxed">
						This page updates automatically when payment clears.
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={statusQ.isFetching}
						onClick={() => void refetchStatus()}
					>
						{statusQ.isFetching ? "Checking…" : "Check payment status"}
					</Button>
				</div>
			) : einvoiceMode ? (
				<EinvoicePaymentStatus
					einvoice={status?.einvoice}
					amountDuePhp={amountDuePhp}
					checking={statusQ.isFetching}
					onCheckStatus={() => void refetchStatus()}
				/>
			) : (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Online payment is not available for this quote.
				</p>
			)}

			{devSimulateEnabled ? (
				<div className="space-y-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 p-3">
					<p className="text-muted-foreground text-xs">
						Dev mode (REN only): skip the e-invoice and confirm this booking quote for local
						testing.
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
	)
}
