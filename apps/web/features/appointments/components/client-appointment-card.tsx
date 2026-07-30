"use client"

import type { Route } from "next"
import Link from "next/link"
import { format, parseISO } from "date-fns"

import type { Appointment } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import type { ClientAppointmentsLayout } from "../lib/client-appointments-layout"
import { SESSION_MODE_LABELS, STATUS_LABELS, type AppointmentStatus } from "../lib/labels"
import { canAccessMeetingLobby } from "../lib/meeting-access"
import { AppointmentAppliedSavedPaymentNotice } from "./appointment-applied-saved-payment-notice"
import { AppointmentEnpCancelledPaymentNotice } from "./appointment-enp-cancelled-payment-notice"
import { AppointmentPaymentReceiptDisclosure } from "./appointment-payment-receipt-disclosure"
import { AppointmentQuotePaymentHoldNotice } from "./appointment-quote-payment-hold-notice"
import { AppointmentRefundStatusNotice } from "./appointment-refund-status-notice"
import { ClientCancelAppointmentButton } from "./client-cancel-appointment-button"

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

const STATUS_BADGE_UI =
	"h-7 min-h-7 rounded-[min(var(--radius-md),12px)] px-2.5 py-0 text-[0.8rem] font-medium"

export function ClientAppointmentCard({
	appointment: a,
	kycVerified,
	layout = "list",
}: {
	appointment: Appointment
	kycVerified: boolean
	layout?: ClientAppointmentsLayout
}) {
	const isGrid = layout === "grid"
	const isCalendar = layout === "calendar"
	const isInPerson = a.sessionMode === "in_person"
	const meetingStarted = a.status === "in_session" && a.canRejoin
	const meetingConfirmed = a.status === "confirmed"
	const showJoinSlot = !isInPerson && (meetingStarted || meetingConfirmed) && kycVerified
	const showKycHint = !isInPerson && canAccessMeetingLobby(a) && !kycVerified
	const modeLabel = isInPerson
		? SESSION_MODE_LABELS.in_person
		: SESSION_MODE_LABELS[a.sessionMode]
	const isConsultation = (a.appointmentPurpose ?? "notarization") === "consultation"
	const titleModeLine = isConsultation
		? `${a.title} · Consultation · ${modeLabel}`
		: `${a.title} · ${modeLabel}`

	let statusHint: string | null = null
	if (a.status === "pending") {
		statusHint = isInPerson
			? "Your notary will review your documents and send a quote. After you accept, meet them in person at the scheduled time."
			: "Your notary will review your documents and send a quote. Review and pay under Book Appointment, then join here once confirmed."
	} else if (isInPerson && (meetingConfirmed || meetingStarted)) {
		statusHint =
			"This is an in-person notarization. Meet your notary at the scheduled time — they will open the IEN session when you arrive."
	} else if (meetingConfirmed && kycVerified) {
		statusHint = "Join will be enabled once the notary starts this meeting."
	}

	const hasNotices =
		Boolean(a.appliedSavedPaymentCredit) || a.status === "confirmed" || a.status === "cancelled"
	const showReceipt = a.status === "ended"

	const statusBadge = (
		<>
			{isConsultation ? (
				<Badge variant="outline" className={isCalendar ? "text-xs" : STATUS_BADGE_UI}>
					Consultation
				</Badge>
			) : null}
			<Badge
				variant={STATUS_VARIANT[a.status]}
				className={isCalendar ? "text-xs" : STATUS_BADGE_UI}
			>
				{STATUS_LABELS[a.status]}
			</Badge>
		</>
	)

	const joinButtonSize = isCalendar ? "default" : "sm"

	const actionControls = (
		<>
			{showJoinSlot ? (
				meetingStarted ? (
					<Link
						href={`/appointments/${a.id}/lobby` as Route}
						className={cn(
							buttonVariants({ size: joinButtonSize, variant: "default" }),
							"inline-flex"
						)}
					>
						Join meeting
					</Link>
				) : (
					<button
						type="button"
						disabled
						aria-disabled="true"
						title="The notary hasn't started this meeting yet"
						className={cn(
							buttonVariants({ size: joinButtonSize, variant: "default" }),
							"inline-flex cursor-not-allowed opacity-50"
						)}
					>
						Join meeting
					</button>
				)
			) : null}
			{showKycHint ? (
				<span
					className="text-muted-foreground text-xs"
					title="Complete identity verification on your Profile first."
				>
					Verify identity on Profile to join
				</span>
			) : null}
			<ClientCancelAppointmentButton appointment={a} />
		</>
	)

	const receiptDisclosure = showReceipt ? (
		<AppointmentPaymentReceiptDisclosure
			appointmentId={a.id}
			appointmentTitle={a.title}
			status={a.status}
			variant="compact"
			presentation="dialog"
			className="w-full"
		/>
	) : null

	const noticeFooter = hasNotices ? (
		<div className={cn("border-t", isCalendar ? "mt-3 space-y-2 pt-3" : "mt-5 space-y-3 pt-5")}>
			{a.appliedSavedPaymentCredit ? (
				<AppointmentAppliedSavedPaymentNotice appointment={a} />
			) : null}
			{a.status === "confirmed" ? (
				<AppointmentQuotePaymentHoldNotice appointmentId={a.id} status={a.status} />
			) : null}
			{a.status === "cancelled" && a.refundRequestStatus ? (
				<AppointmentRefundStatusNotice status={a.refundRequestStatus} />
			) : a.status === "cancelled" ? (
				<AppointmentEnpCancelledPaymentNotice appointment={a} />
			) : null}
		</div>
	) : null

	if (isCalendar) {
		return (
			<article className="px-4 py-3.5 sm:px-5">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
					<div className="min-w-0 flex-1 space-y-1.5">
						<div className="flex flex-wrap items-center gap-2">
							<p className="truncate text-base leading-snug font-semibold sm:text-lg">
								{a.enpName}
							</p>
							{statusBadge}
						</div>
						<p className="text-foreground text-sm font-medium sm:text-base">{a.title}</p>
						<p className="text-muted-foreground text-sm">
							{format(parseISO(a.scheduledAt), "h:mm a")}
							<span className="text-muted-foreground/50 mx-1.5" aria-hidden>
								·
							</span>
							{modeLabel}
							{isConsultation ? null : (
								<>
									<span className="text-muted-foreground/50 mx-1.5" aria-hidden>
										·
									</span>
									Notarization
								</>
							)}
						</p>
						{statusHint ? (
							<p className="text-muted-foreground line-clamp-2 text-sm leading-relaxed">
								{statusHint}
							</p>
						) : null}
					</div>

					<div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
						{actionControls}
					</div>
				</div>
				{receiptDisclosure ? <div className="mt-3">{receiptDisclosure}</div> : null}
				{noticeFooter}
			</article>
		)
	}

	return (
		<article className={cn("px-5 py-5 sm:px-6 sm:py-6", isGrid && "flex h-full flex-col")}>
			{isGrid ? (
				<>
					<div className="flex flex-1 flex-col gap-4">
						{statusBadge}
						<div className="min-w-0 flex-1 space-y-2">
							<p className="line-clamp-2 text-sm font-semibold">{a.enpName}</p>
							<p className="text-muted-foreground line-clamp-2 text-sm">{titleModeLine}</p>
							<p className="text-muted-foreground text-sm">
								{format(parseISO(a.scheduledAt), "MMM d, yyyy · h:mm a")}
							</p>
							{statusHint ? (
								<p className="text-muted-foreground line-clamp-3 pt-1 text-sm leading-relaxed">
									{statusHint}
								</p>
							) : null}
						</div>
						<div className="flex flex-wrap items-center gap-2.5">{actionControls}</div>
					</div>
					{receiptDisclosure ? <div className="mt-4">{receiptDisclosure}</div> : null}
					{noticeFooter}
				</>
			) : (
				<>
					<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
						<div className="min-w-0 flex-1 space-y-2">
							<div className="flex flex-wrap items-center gap-2 lg:hidden">
								{statusBadge}
								{actionControls}
							</div>
							<p className="text-sm font-semibold">{a.enpName}</p>
							<p className="text-muted-foreground text-sm">{titleModeLine}</p>
							<p className="text-muted-foreground text-sm">
								{format(parseISO(a.scheduledAt), "MMM d, yyyy · h:mm a")}
							</p>
							{statusHint ? (
								<p className="text-muted-foreground max-w-3xl pt-1 text-sm leading-relaxed">
									{statusHint}
								</p>
							) : null}
						</div>

						<div className="flex w-full flex-col gap-3 lg:w-64 lg:shrink-0">
							<div className="hidden flex-wrap items-center justify-end gap-2.5 lg:flex">
								{statusBadge}
								{actionControls}
							</div>
							{receiptDisclosure}
						</div>
					</div>
					{noticeFooter}
				</>
			)}
		</article>
	)
}
