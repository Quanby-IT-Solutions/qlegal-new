"use client"

import { format, parseISO } from "date-fns"

import {
	quoteRequiresClientPayment,
	type Appointment,
	type BookingQuotePaymentStatus,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { commissionBlocksSessionStart } from "@/features/dashboard/lib/enp-commission-gate"
import { useSessionStartBlockedByEdst } from "@/features/edst/api/edst.hooks"
import { EDST_SESSION_START_BLOCKED_TITLE } from "@/features/edst/lib/edst-session-start-gate"

import { useBookingQuotePaymentStatusQuery } from "../api/appointments.hooks"
import type { AppointmentRowModel } from "../lib/appointment-row-model"
import { canEnpRescheduleRenAppointment } from "../lib/can-enp-reschedule-ren"
import {
	appointmentStatusDisplayLabel,
	isAppointmentRescheduledWaiting,
	RESCHEDULED_STATUS_BADGE_CLASSNAME,
	SESSION_MODE_LABELS,
	type AppointmentStatus,
} from "../lib/labels"
import { canAccessMeetingLobby } from "../lib/meeting-access"
import { AppointmentPaymentReceiptDisclosure } from "./appointment-payment-receipt-disclosure"
import { QuotePaymentDeadlineControl } from "./quote-payment-deadline-control"

type RowMode = AppointmentRowModel["mode"]

interface AppointmentRowProps {
	appointment: AppointmentRowModel
	/** Calendar view uses larger type and a simpler meta line. */
	variant?: "default" | "calendar"
	onConfirm: (id: string) => void
	onSendQuote: (appointment: AppointmentRowModel) => void
	onCancel: (id: string) => void
	onJoinLobby: (id: string) => void
	onReschedule?: (appointment: AppointmentRowModel) => void
	kycVerified: boolean
	commissionBlocked: boolean
}

const STATUS_VARIANT: Record<
	AppointmentStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	pending: "outline",
	quote_sent: "secondary",
	confirmed: "default",
	in_session: "secondary",
	ended: "outline",
	declined: "destructive",
	cancelled: "outline",
}

const MODE_LABELS_ROW: Record<RowMode, string> = {
	"remote": SESSION_MODE_LABELS.remote,
	"in-person": SESSION_MODE_LABELS.in_person,
	"hybrid": SESSION_MODE_LABELS.hybrid,
}

function displayTime(appointment: AppointmentRowModel): string {
	try {
		return format(parseISO(appointment.scheduledAt), "h:mm a")
	} catch {
		return appointment.scheduledTime
	}
}

export function AppointmentRow({
	appointment: a,
	variant = "default",
	onConfirm,
	onSendQuote,
	onCancel,
	onJoinLobby,
	onReschedule,
	kycVerified,
	commissionBlocked,
}: AppointmentRowProps) {
	const needsQuote = a.status === "pending" && a.documentsCount > 0
	const isCalendar = variant === "calendar"
	const isConsultation = (a.appointmentPurpose ?? "notarization") === "consultation"
	const startMeetingLabel = isConsultation
		? "Start consultation"
		: a.mode === "remote"
			? "Start REN"
			: "Start meeting"
	const edstBlocksStartRen = useSessionStartBlockedByEdst(
		"appointment",
		a.id,
		!isConsultation && a.mode === "remote" && a.status === "confirmed"
	)
	const joinMeetingLabel = isConsultation
		? "Join consultation"
		: a.mode === "remote"
			? "Join REN"
			: "Join meeting"
	const canReschedule =
		!HIDE_SCHEDULE_TIMES && Boolean(onReschedule) && canEnpRescheduleRenAppointment(a)
	const showStartOrJoin =
		canAccessMeetingLobby(a as Appointment) && (a.status !== "confirmed" || a.canStart === true)
	const timeLabel = displayTime(a)
	const note = a.purpose?.trim() && a.purpose.trim() !== a.title.trim() ? a.purpose.trim() : null

	// Only direct-to-ENP (GCash/bank) quotes can have a submitted proof. One fetch per such
	// row, no polling; the payment-updated event refreshes it (same as ENP review cards).
	const awaitsExternalPayment =
		a.status === "quote_sent" &&
		a.quotePaymentChannel === "external" &&
		quoteRequiresClientPayment({
			quotePaymentChannel: a.quotePaymentChannel,
			quoteExternalPaidFeePhp: a.quoteExternalPaidFeePhp,
			quoteTotalPhp: a.quoteTotalPhp ?? 0,
		})
	const quotePaymentStatusQ = useBookingQuotePaymentStatusQuery(a.id, {
		enabled: awaitsExternalPayment,
		pollWhileUnpaid: false,
	})
	const externalProofSubmitted =
		awaitsExternalPayment &&
		(quotePaymentStatusQ.data as BookingQuotePaymentStatus | undefined)?.externalPayment
			?.proofStatus === "submitted"

	return (
		<Card size={isCalendar ? "default" : "sm"} className="w-full">
			<CardContent className={cn("flex flex-col", isCalendar ? "gap-3.5" : "gap-2.5")}>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div className={cn("min-w-0 flex-1", isCalendar ? "space-y-1.5" : "space-y-0.5")}>
						<div className="flex flex-wrap items-center gap-2">
							<span
								className={cn(
									"truncate font-medium",
									isCalendar ? "text-base sm:text-lg" : "text-sm"
								)}
							>
								{a.clientName}
							</span>
							{isConsultation ? (
								<Badge variant="outline" className={isCalendar ? "text-xs" : "text-[0.625rem]"}>
									Consultation
								</Badge>
							) : null}
							<Badge
								variant={
									isAppointmentRescheduledWaiting(a) ? "outline" : STATUS_VARIANT[a.status]
								}
								className={cn(
									isCalendar ? "text-xs" : "text-[0.625rem]",
									isAppointmentRescheduledWaiting(a) && RESCHEDULED_STATUS_BADGE_CLASSNAME
								)}
							>
								{appointmentStatusDisplayLabel(a)}
							</Badge>
						</div>

						{isCalendar ? (
							<>
								<p className="text-foreground text-sm font-medium sm:text-base">{a.title}</p>
								<p className="text-muted-foreground text-sm">
									{HIDE_SCHEDULE_TIMES ? null : (
										<>
											{timeLabel}
											<span className="text-muted-foreground/50 mx-1.5" aria-hidden>
												·
											</span>
										</>
									)}
									{MODE_LABELS_ROW[a.mode]}
									{!isConsultation ? (
										<>
											<span className="text-muted-foreground/50 mx-1.5" aria-hidden>
												·
											</span>
											Notarization
										</>
									) : null}
								</p>
								{note ? <p className="text-muted-foreground line-clamp-2 text-sm">{note}</p> : null}
							</>
						) : (
							<>
								<p className="text-muted-foreground text-xs">
									{a.title} · {isConsultation ? "Consultation · " : null}
									{MODE_LABELS_ROW[a.mode]}
									{HIDE_SCHEDULE_TIMES ? null : ` · ${a.scheduledDate} at ${a.scheduledTime}`}
								</p>
								{note ? <p className="text-muted-foreground line-clamp-1 text-xs">{note}</p> : null}
							</>
						)}

						{a.status === "declined" && a.declineReason ? (
							<p className={cn("text-destructive italic", isCalendar ? "text-sm" : "text-xs")}>
								Reason: {a.declineReason}
							</p>
						) : null}
						{a.status === "cancelled" && a.declineReason ? (
							<p className={cn("text-destructive italic", isCalendar ? "text-sm" : "text-xs")}>
								Reason: {a.declineReason}
							</p>
						) : null}
					</div>

					<div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
						{a.status === "pending" ? (
							<>
								{needsQuote ? (
									<Button size={isCalendar ? "default" : "sm"} onClick={() => onSendQuote(a)}>
										Send quote
									</Button>
								) : (
									<Button size={isCalendar ? "default" : "sm"} onClick={() => onConfirm(a.id)}>
										Confirm
									</Button>
								)}
								<Button
									size={isCalendar ? "default" : "sm"}
									variant="destructive"
									onClick={() => onCancel(a.id)}
								>
									Cancel
								</Button>
							</>
						) : null}
						{(a.status === "quote_sent" ||
							a.status === "confirmed" ||
							a.status === "in_session") && (
							<>
								{canReschedule ? (
									<Button
										size={isCalendar ? "default" : "sm"}
										variant="outline"
										type="button"
										onClick={() => onReschedule?.(a)}
									>
										Reschedule
									</Button>
								) : null}
								<Button
									size={isCalendar ? "default" : "sm"}
									variant="destructive"
									onClick={() => onCancel(a.id)}
								>
									Cancel
								</Button>
							</>
						)}
						{a.status === "quote_sent" ? (
							quoteRequiresClientPayment({
								quotePaymentChannel: a.quotePaymentChannel,
								quoteExternalPaidFeePhp: a.quoteExternalPaidFeePhp,
								quoteTotalPhp: a.quoteTotalPhp ?? 0,
							}) ? (
								<div className="flex flex-wrap items-center justify-end gap-2">
									<span className={cn("text-muted-foreground", isCalendar ? "text-sm" : "text-xs")}>
										{externalProofSubmitted ? "Client submitted proof of payment" : "Awaiting client payment"}
									</span>
									<QuotePaymentDeadlineControl
										inline
										appointmentId={a.id}
										quoteExpiresAt={a.quoteExpiresAt}
										align="end"
									/>
								</div>
							) : (
								<span className={cn("text-muted-foreground", isCalendar ? "text-sm" : "text-xs")}>
									Awaiting client response
								</span>
							)
						) : null}
						{showStartOrJoin && kycVerified ? (
							<Button
								size={isCalendar ? "default" : "sm"}
								type="button"
								disabled={
									a.status === "confirmed" &&
									startMeetingLabel === "Start REN" &&
									edstBlocksStartRen
								}
								onClick={() => onJoinLobby(a.id)}
								title={
									a.status === "confirmed" &&
									startMeetingLabel === "Start REN" &&
									edstBlocksStartRen
										? EDST_SESSION_START_BLOCKED_TITLE
										: commissionBlocksSessionStart(
													commissionBlocked,
													a.appointmentPurpose
											  )
											? "Your notarial commission must be active to start or join this session."
											: undefined
								}
							>
								{a.status === "confirmed" ? startMeetingLabel : joinMeetingLabel}
							</Button>
						) : null}
						{showStartOrJoin && !kycVerified ? (
							<span
								className={cn("text-muted-foreground", isCalendar ? "text-sm" : "text-xs")}
								title="Complete identity verification on your Profile first."
							>
								Verify identity on Profile to join
							</span>
						) : null}
					</div>
				</div>
				<AppointmentPaymentReceiptDisclosure
					isConsultation={a.appointmentPurpose === "consultation"}
					appointmentId={a.id}
					appointmentTitle={a.title}
					status={a.status}
					billingArrangementFeePhp={a.quoteExternalPaidFeePhp}
				/>
			</CardContent>
		</Card>
	)
}
