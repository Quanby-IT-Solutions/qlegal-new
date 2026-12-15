"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { toast } from "sonner"

import type {
	Appointment,
	BookingQuotePaymentStatus,
	ClientSelectableQuotePaymentChannel,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
	useSelectBookingQuotePaymentChannelMutation,
} from "@/features/appointments/api/appointments.hooks"

import { BookingQuotePaymentPanel } from "./booking-quote-payment-panel"

type PaymentMethodChoice = "online" | "cash"

const CHANNEL_LABELS: Record<ClientSelectableQuotePaymentChannel, string> = {
	paymongo: "Card or QR Ph (PayMongo)",
	altpaynet: "Online payment (AltPayNet)",
	external: "External (GCash, Maya, bank transfer)",
	cash: "Cash",
}

const PAYMONGO_NOT_SET_UP_HINT = "This notary hasn't set up PayMongo yet."

const CHANNEL_HINTS: Record<ClientSelectableQuotePaymentChannel, string> = {
	paymongo: "Pay by card or QR Ph on PayMongo Hosted Checkout.",
	altpaynet: "Pay online through the AltPayNet checkout.",
	external: "Pay your notary directly and upload proof. They confirm the payment.",
	cash: "Pay your notary in cash. No online payment is required now.",
}

export interface BookingQuotePaymentContentProps {
	appointment: Appointment
	enabled?: boolean
	onConfirmed?: () => void
	onBack?: () => void
	/** When set (e.g. document review IEN), cash confirm uses this instead of appointment accept. */
	onAcceptCash?: () => void
	idPrefix?: string
	/** Hide server fee breakdown when quotation is already shown above. */
	hideFeeBreakdown?: boolean
	/** Notarial + Platform fee ₱ (unused for MDR; kept for call-site compatibility). */
	quoteFeeBasePhp?: number
	/**
	 * @deprecated Quote settlement is e-invoice only; always cleared to null.
	 */
	onOnlineFacilityPreviewChange?: (preview: null) => void
	/** RON-141: false for a Certified True Copy quote — never offer or accept cash. */
	allowCash?: boolean
	/** Toast shown once the quote is paid (defaults to booking wording). */
	paidMessage?: string
	/** `sheet`: mobile quote sheet styling (outlined selectable payment options). */
	variant?: "default" | "sheet"
	/**
	 * When provided, the primary action renders into this element (e.g. a sticky sheet
	 * footer) instead of the inline action row. `null` while the element mounts.
	 */
	actionsContainer?: HTMLElement | null
}

/** Inline payment UI for quote review (e-invoice, or cash for in-person sessions). */
export function BookingQuotePaymentContent({
	appointment,
	enabled = true,
	onConfirmed,
	onBack,
	onAcceptCash,
	idPrefix = "quote-pay",
	hideFeeBreakdown = false,
	onOnlineFacilityPreviewChange,
	allowCash = true,
	paidMessage = "Payment received — booking confirmed",
	variant = "default",
	actionsContainer,
}: BookingQuotePaymentContentProps) {
	const sheet = variant === "sheet"
	const actionsExternal = actionsContainer !== undefined
	const acceptQuote = useAcceptBookingQuoteMutation()
	const selectChannel = useSelectBookingQuotePaymentChannelMutation()
	const aptQ = useAppointmentQuery(enabled ? appointment.id : undefined)
	const liveAppointment = (aptQ.data as Appointment | undefined) ?? appointment
	const lockedChannel = liveAppointment.quotePaymentChannel
	const needsChannelChoice = !lockedChannel
	const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethodChoice>("online")
	const [pendingChannel, setPendingChannel] =
		React.useState<ClientSelectableQuotePaymentChannel | null>(null)
	const paidHandledRef = React.useRef(false)

	const appointmentConfirmed =
		aptQ.data?.status === "confirmed" || appointment.status === "confirmed"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: enabled && !appointmentConfirmed,
	})
	const paymentStatus = paymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const offeredChannels =
		paymentStatus?.availablePaymentChannels ??
		([] as ClientSelectableQuotePaymentChannel[])
	// RON-141 / RON-188: CTC quote shells omit cash from availablePaymentChannels. Until the
	// status loads, only a locked cash quote may show cash (avoids a cash flash on CTC).
	const channels = paymentStatus?.availablePaymentChannels
	const apiOffersCash = channels
		? channels.includes("cash")
		: lockedChannel === "cash"
	const cashEnabled = allowCash && apiOffersCash
	const isInPerson = cashEnabled && liveAppointment.sessionMode === "in_person"
	const cashQuote = cashEnabled && lockedChannel === "cash"
	const showOnlineFlow =
		!needsChannelChoice && !cashQuote && (!isInPerson || paymentMethod === "online")
	const availableChannels = React.useMemo(
		() => (cashEnabled ? offeredChannels : offeredChannels.filter(c => c !== "cash")),
		[cashEnabled, offeredChannels]
	)
	// PayMongo is selectable only when this quote's ENP has an active, verified PayMongo link;
	// otherwise it is shown disabled so the payment can never land in Quanby's account.
	// An older backend that omits the flag keeps the previous behavior.
	const paymongoDisabled =
		paymentStatus?.enpPaymongoEnabled === false && availableChannels.includes("paymongo")
	const selectableChannels = React.useMemo(
		() =>
			paymongoDisabled ? availableChannels.filter(c => c !== "paymongo") : availableChannels,
		[availableChannels, paymongoDisabled]
	)
	const quotePaid = paymentStatus?.paid ?? appointmentConfirmed
	const externalMode = Boolean(paymentStatus?.externalPayment)
	const checkoutUrl = paymentStatus?.checkoutUrl?.trim() || ""
	const paymongoMode =
		!externalMode &&
		(paymentStatus?.paymentProvider === "paymongo" ||
			lockedChannel === "paymongo" ||
			Boolean(checkoutUrl))
	const einvoiceMode =
		!externalMode &&
		!paymongoMode &&
		Boolean(paymentStatus?.einvoiceEnabled || paymentStatus?.einvoice?.paymentUrl)

	React.useEffect(() => {
		if (!enabled) {
			setPaymentMethod("online")
			setPendingChannel(null)
			paidHandledRef.current = false
		}
	}, [enabled])

	React.useEffect(() => {
		if (!needsChannelChoice || availableChannels.length === 0) return
		setPendingChannel(current =>
			current && selectableChannels.includes(current) ? current : (selectableChannels[0] ?? null)
		)
	}, [availableChannels, selectableChannels, needsChannelChoice])

	React.useEffect(() => {
		onOnlineFacilityPreviewChange?.(null)
	}, [enabled, onOnlineFacilityPreviewChange, showOnlineFlow])

	const handlePaid = React.useCallback(() => {
		if (paidHandledRef.current) return
		paidHandledRef.current = true
		toast.success(paidMessage)
		onConfirmed?.()
	}, [onConfirmed, paidMessage])

	React.useEffect(() => {
		if (!enabled || !quotePaid || paidHandledRef.current) return
		handlePaid()
	}, [enabled, handlePaid, quotePaid])

	function handleAcceptCash() {
		if (onAcceptCash) {
			onAcceptCash()
			return
		}
		if (acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: appointment.id, paymentMethod: "cash" },
			{
				onSuccess: () => {
					toast.success("Quote accepted — pay your notary in person at the session")
					onConfirmed?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
			}
		)
	}

	function handleSelectChannel() {
		if (!pendingChannel || selectChannel.isPending) return
		selectChannel.mutate(
			{ id: appointment.id, paymentChannel: pendingChannel },
			{
				onSuccess: () => {
					toast.success(
						pendingChannel === "cash"
							? "Cash selected — confirm below"
							: "Payment method selected"
					)
					void aptQ.refetch()
					void paymentStatusQ.refetch()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not select payment method"))
				},
			}
		)
	}

	if (needsChannelChoice) {
		const continueButton = (
			<Button
				type="button"
				onClick={handleSelectChannel}
				disabled={
					!pendingChannel ||
					selectChannel.isPending ||
					selectableChannels.length === 0 ||
					(pendingChannel === "paymongo" && paymongoDisabled)
				}
			>
				{selectChannel.isPending ? "Saving…" : "Continue"}
			</Button>
		)
		return (
			<div className="space-y-4">
				<div className="space-y-2">
					<Label className={cn("text-xs", sheet && "text-base font-semibold")}>
						How will you pay?
					</Label>
					{paymentStatusQ.isLoading && availableChannels.length === 0 ? (
						<p className="text-muted-foreground text-sm">Loading payment options…</p>
					) : availableChannels.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No payment methods are available yet. Ask your notary to set up card or transfer
							details, then try again.
						</p>
					) : (
						<RadioGroup
							value={pendingChannel ?? ""}
							onValueChange={v => {
								const next = v as ClientSelectableQuotePaymentChannel
								if (next === "paymongo" && paymongoDisabled) return
								setPendingChannel(next)
							}}
							className="grid gap-2"
						>
							{availableChannels.map(channel => {
								const disabled = channel === "paymongo" && paymongoDisabled
								return (
								<div
									key={channel}
									data-selected={pendingChannel === channel ? "" : undefined}
									aria-disabled={disabled || undefined}
									className={cn(
										"flex items-start gap-2 rounded-lg border p-3",
										disabled && "cursor-not-allowed opacity-50",
										sheet && "gap-3 rounded-xl p-4",
										sheet &&
											pendingChannel === channel &&
											"border-primary bg-primary/5 dark:border-blue-300 dark:bg-blue-400/10"
									)}
								>
									<RadioGroupItem
										value={channel}
										id={`${idPrefix}-channel-${channel}`}
										className="mt-0.5"
										disabled={disabled}
									/>
									<Label
										htmlFor={`${idPrefix}-channel-${channel}`}
										className={cn(
											"space-y-0.5 font-normal",
											disabled ? "cursor-not-allowed" : "cursor-pointer"
										)}
									>
										<span className="block font-medium">{CHANNEL_LABELS[channel]}</span>
										<span className="text-muted-foreground block text-xs">
											{disabled ? PAYMONGO_NOT_SET_UP_HINT : CHANNEL_HINTS[channel]}
										</span>
									</Label>
								</div>
								)
							})}
						</RadioGroup>
					)}
				</div>
				{actionsExternal ? (
					actionsContainer ? (
						createPortal(continueButton, actionsContainer)
					) : null
				) : (
					<div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
						{onBack ? (
							<Button type="button" variant="outline" onClick={onBack}>
								Back
							</Button>
						) : (
							<span />
						)}
						{continueButton}
					</div>
				)}
			</div>
		)
	}

	/** Sheet footer: the external proof panel renders Submit or the waiting status there instead of the hint. */
	const externalSubmitInFooter = actionsExternal && showOnlineFlow && !quotePaid && externalMode
	const inlinePrimaryAction =
		cashQuote || (isInPerson && paymentMethod === "cash") ? (
			<Button
				type="button"
				onClick={handleAcceptCash}
				disabled={!onAcceptCash && acceptQuote.isPending}
			>
				{!onAcceptCash && acceptQuote.isPending ? "Confirming…" : "Confirm (pay cash)"}
			</Button>
		) : showOnlineFlow && quotePaid ? (
			<Button type="button" onClick={() => onConfirmed?.()}>
				Done
			</Button>
		) : showOnlineFlow && (externalMode || einvoiceMode || paymongoMode) ? (
			<p className="text-muted-foreground self-center text-xs">
				{externalMode
					? "Upload your proof of payment so your notary can confirm"
					: paymongoMode
						? checkoutUrl
							? "Pay by card or QR Ph in the PayMongo checkout window to confirm"
							: "Preparing PayMongo checkout…"
						: "Pay the e-invoice sent to your email to confirm"}
			</p>
		) : null
	const primaryAction = externalSubmitInFooter ? null : inlinePrimaryAction

	return (
		<div className="space-y-4">
			{isInPerson && !cashQuote ? (
				<div className="space-y-2">
					<Label className="text-xs">Payment method</Label>
					<RadioGroup
						value={paymentMethod}
						onValueChange={v => setPaymentMethod(v as PaymentMethodChoice)}
						className="grid gap-2"
					>
						<div className="flex items-center gap-2 rounded-lg border p-3">
							<RadioGroupItem value="online" id={`${idPrefix}-online`} />
							<Label htmlFor={`${idPrefix}-online`} className="cursor-pointer font-normal">
								{externalMode
									? "Pay your notary directly online"
									: einvoiceMode
										? "Pay online through the e-invoice"
										: "Pay online"}
							</Label>
						</div>
						<div className="flex items-center gap-2 rounded-lg border p-3">
							<RadioGroupItem value="cash" id={`${idPrefix}-cash`} />
							<Label htmlFor={`${idPrefix}-cash`} className="cursor-pointer font-normal">
								Pay cash in person at the session
							</Label>
						</div>
					</RadioGroup>
				</div>
			) : null}

			{cashQuote ? (
				<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
					<p className="text-muted-foreground text-xs">
						{isInPerson
							? "You will pay your notary in cash at the session. No online payment is required now."
							: "You will pay your notary in cash. No online payment is required now."}
					</p>
					{typeof liveAppointment.quoteTotalPhp === "number" &&
					liveAppointment.quoteTotalPhp > 0 ? (
						<p className="font-semibold">
							Amount due in cash: ₱{liveAppointment.quoteTotalPhp.toLocaleString("en-PH")}
						</p>
					) : null}
				</div>
			) : showOnlineFlow ? (
				<BookingQuotePaymentPanel
					isConsultation={liveAppointment.appointmentPurpose === "consultation"}
					appointmentId={appointment.id}
					enabled={enabled && showOnlineFlow}
					onPaid={handlePaid}
					hideFeeBreakdown={hideFeeBreakdown}
					submitContainer={actionsContainer}
				/>
			) : (
				<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
					<p className="text-muted-foreground text-xs">
						You will pay your notary in cash at the session. No online payment is required now
						{einvoiceMode ? " — you do not need to pay the emailed e-invoice" : ""}.
					</p>
					{typeof liveAppointment.quoteTotalPhp === "number" &&
					liveAppointment.quoteTotalPhp > 0 ? (
						<p className="font-semibold">
							Notarial fees due at session: ₱
							{liveAppointment.quoteTotalPhp.toLocaleString("en-PH")}
						</p>
					) : null}
				</div>
			)}

			{actionsExternal ? (
				actionsContainer && primaryAction ? (
					createPortal(primaryAction, actionsContainer)
				) : null
			) : (
				<div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
					{onBack ? (
						<Button type="button" variant="outline" onClick={onBack}>
							Back
						</Button>
					) : (
						<span />
					)}
					{primaryAction}
				</div>
			)}
		</div>
	)
}
