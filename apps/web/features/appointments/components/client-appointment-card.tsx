"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, parseISO } from "date-fns"

import { quoteRequiresClientPayment, type Appointment } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { RateNotaryDialog } from "@/features/notary-directory/components/rate-notary-dialog"
import { getClientNotaryRating } from "@/features/notary-directory/lib/client-notary-ratings"

import type { ClientAppointmentsLayout } from "../lib/client-appointments-layout"
import {
	appointmentStatusDisplayLabel,
	isAppointmentRescheduledWaiting,
	RESCHEDULED_STATUS_BADGE_CLASSNAME,
	sessionModeDisplayLabel,
	type AppointmentStatus,
} from "../lib/labels"
import {
	buildIenSignHref,
	canAccessMeetingLobby,
	viewerIsInPersonIenBookingClient,
	viewerSignsOnIenAsBookingClient,
} from "../lib/meeting-access"
import { formatQuoteDeadline } from "../lib/quote-payment-deadline"
import { useAppointmentRequesterOnly } from "../lib/use-appointment-requester-only"
import { viewerSessionEntry } from "../lib/viewer-session-entry"
import { AppointmentAppliedSavedPaymentNotice } from "./appointment-applied-saved-payment-notice"
import { AppointmentEnpCancelledPaymentNotice } from "./appointment-enp-cancelled-payment-notice"
import { AppointmentEnpChangeRequestPanel } from "./appointment-enp-change-request-panel"
import { AppointmentPaymentReceiptDisclosure } from "./appointment-payment-receipt-disclosure"
import { AppointmentQuotePaymentHoldNotice } from "./appointment-quote-payment-hold-notice"
import { AppointmentRefundStatusNotice } from "./appointment-refund-status-notice"
import { BookingQuoteReviewDialog } from "./booking-quote-review-dialog"
import { ClientCancelAppointmentButton } from "./client-cancel-appointment-button"
import { useGuestInviteSigningState } from "./ien-guest-session-status-card"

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

function clientDisplayedSchedule(appointment: Appointment): string {
	return (
		appointment.sessionSignerSlots?.find(slot => slot.role === "enp")?.scheduledAt ??
		appointment.scheduledAt
	)
}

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
	const meetingStarted = a.status === "in_session" && a.canRejoin
	const meetingConfirmed = a.status === "confirmed"
	const startWindowOpen = a.canStart === true
	// The booking client's actions (start, IEN signing link, cancel, rate) are not an invited
	// guest's: guests get their own join / sign button from viewerSessionEntry below.
	const invitee = a.viewerIsGuestInvitee === true
	const signingState = useGuestInviteSigningState(a)
	const viewerSigned = signingState === "signed" || signingState === "notarized"
	const inviteEntry = invitee
		? viewerSessionEntry(a, {
				userId: null,
				viewerSigned,
				viewerAwaitingAssignment: signingState === "waiting",
			})
		: null
	const canOpenMeetingLobby = !invitee && canAccessMeetingLobby(a, { viewerUserId: a.clientId })
	const clientUsesIenSigning = !invitee && viewerSignsOnIenAsBookingClient(a, a.clientId)
	// A booking client who ticked "I'm not a signer" on every document doesn't start or join
	// the REN, and doesn't sign on the IEN signing page either.
	const { bookingClientRequesterOnly } = useAppointmentRequesterOnly(a)
	// Pure in-person (IEN): a live session is always joinable (`canStart` is false once in
	// session); a confirmed booking unlocks with `canStart`. Hybrid keeps its confirmed link.
	const clientJoinsInPersonIen = !invitee && viewerIsInPersonIenBookingClient(a, a.clientId)
	const clientIenSigningOpen = clientJoinsInPersonIen
		? a.status === "in_session" || (a.status === "confirmed" && startWindowOpen)
		: a.status === "confirmed" || a.status === "in_session"
	const showIenSigning =
		clientUsesIenSigning &&
		!viewerSigned &&
		kycVerified &&
		clientIenSigningOpen &&
		!bookingClientRequesterOnly
	// Requester-only booking clients may still join the REN to observe (they are not signers).
	const showJoinSlot =
		canOpenMeetingLobby && (meetingStarted || meetingConfirmed) && kycVerified
	const showClientStart = showJoinSlot && meetingConfirmed && startWindowOpen && !meetingStarted
	const showClientWaitingForWindow =
		showJoinSlot && meetingConfirmed && !startWindowOpen && !meetingStarted
	const showKycHint =
		(canOpenMeetingLobby || (clientUsesIenSigning && clientIenSigningOpen)) && !kycVerified
	const modeLabel = sessionModeDisplayLabel(a, "client")
	const isConsultation = (a.appointmentPurpose ?? "notarization") === "consultation"
	const displayedScheduledAt = clientDisplayedSchedule(a)
	const startMeetingLabel = isConsultation
		? "Start consultation"
		: a.sessionMode === "remote"
			? "Start REN"
			: "Start meeting"
	const joinMeetingLabel = isConsultation
		? "Join consultation"
		: a.sessionMode === "remote"
			? "Join REN"
			: "Join meeting"
	const [quoteReviewOpen, setQuoteReviewOpen] = React.useState(false)
	const titleModeLine = isConsultation
		? `${a.title} · Consultation · ${modeLabel}`
		: `${a.title} · ${modeLabel}`

	const [rateOpen, setRateOpen] = React.useState(false)
	const [ratingTick, setRatingTick] = React.useState(0)
	const existingRating = React.useMemo(() => {
		void ratingTick
		return getClientNotaryRating(a.id)
	}, [a.id, ratingTick])
	const canRate = !invitee && a.status === "ended" && !existingRating

	let statusHint: string | null = null
	if (a.status === "pending") {
		statusHint =
			"Your notary will review your documents and send a quote. Review and pay under Book Appointment, then join here once confirmed."
	} else if (
		a.status === "quote_sent" &&
		a.quoteExpiresAt &&
		quoteRequiresClientPayment({
			quotePaymentChannel: a.quotePaymentChannel,
			quoteExternalPaidFeePhp: a.quoteExternalPaidFeePhp,
			quoteTotalPhp: a.quoteTotalPhp ?? 0,
		})
	) {
		statusHint = `Pay by ${formatQuoteDeadline(a.quoteExpiresAt)}. The quote can be cancelled if it is still unpaid.`
	}

	const hasFooterNotices = Boolean(a.appliedSavedPaymentCredit) || a.status === "cancelled"
	const isSampleEndedSession = a.id.startsWith("sample-ended-session-")
	const showReceipt = a.status === "ended" && !isSampleEndedSession

	const statusBadge = (
		<>
			{isConsultation ? (
				<Badge variant="outline" className={isCalendar ? "text-xs" : STATUS_BADGE_UI}>
					Consultation
				</Badge>
			) : null}
			<Badge
				variant={isAppointmentRescheduledWaiting(a) ? "outline" : STATUS_VARIANT[a.status]}
				className={cn(
					isCalendar ? "text-xs" : STATUS_BADGE_UI,
					isAppointmentRescheduledWaiting(a) && RESCHEDULED_STATUS_BADGE_CLASSNAME
				)}
			>
				{appointmentStatusDisplayLabel(a)}
			</Badge>
			{a.status === "confirmed" ? (
				<AppointmentQuotePaymentHoldNotice appointmentId={a.id} status={a.status} />
			) : null}
		</>
	)

	const joinButtonSize = isCalendar ? "default" : "sm"

	const rateControls = canRate ? (
		<Button
			type="button"
			size={joinButtonSize}
			variant="outline"
			className="gap-1.5"
			onClick={() => setRateOpen(true)}
		>
			<HugeiconsIcon icon={StarIcon} strokeWidth={1.75} className="size-3.5" aria-hidden />
			Rate notary
		</Button>
	) : existingRating && a.status === "ended" ? (
		<span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
			<HugeiconsIcon
				icon={StarIcon}
				strokeWidth={0}
				className="size-3.5 fill-amber-400 text-amber-400"
				aria-hidden
			/>
			Rated {existingRating.rating}★
		</span>
	) : null

	const actionControls = (
		<>
			<Link
				href={`/appointments/${a.id}` as Route}
				className={cn(buttonVariants({ size: joinButtonSize, variant: "outline" }), "inline-flex")}
			>
				View details
			</Link>
			{a.status === "quote_sent" ? (
				<Button type="button" size={joinButtonSize} onClick={() => setQuoteReviewOpen(true)}>
					Review quote
				</Button>
			) : null}
			{inviteEntry?.kind === "waiting" ? (
				<Button type="button" size={joinButtonSize} variant="outline" disabled>
					Waiting for notary
				</Button>
			) : inviteEntry ? (
				<Link
					href={inviteEntry.href}
					className={cn(
						buttonVariants({ size: joinButtonSize, variant: "default" }),
						"inline-flex"
					)}
				>
					{inviteEntry.kind === "sign" ? "Open signing" : joinMeetingLabel}
				</Link>
			) : null}
			{showIenSigning ? (
				<Link
					href={buildIenSignHref({ appointmentId: a.id, role: "principal" }) as Route}
					className={cn(
						buttonVariants({ size: joinButtonSize, variant: "default" }),
						"inline-flex"
					)}
				>
					{clientJoinsInPersonIen ? "Join session" : "Open signing link"}
				</Link>
			) : null}
			{showJoinSlot ? (
				meetingStarted ? (
					<Link
						href={`/appointments/${a.id}/lobby` as Route}
						className={cn(
							buttonVariants({ size: joinButtonSize, variant: "default" }),
							"inline-flex"
						)}
					>
						{joinMeetingLabel}
					</Link>
				) : showClientStart ? (
					<Link
						href={`/appointments/${a.id}/lobby` as Route}
						className={cn(
							buttonVariants({ size: joinButtonSize, variant: "default" }),
							"inline-flex"
						)}
					>
						{startMeetingLabel}
					</Link>
				) : showClientWaitingForWindow ? (
					<TooltipProvider delay={150}>
						<Tooltip>
							<TooltipTrigger
								render={
									<button
										type="button"
										aria-disabled="true"
										className={cn(
											buttonVariants({ size: joinButtonSize, variant: "default" }),
											"inline-flex cursor-not-allowed opacity-50"
										)}
									>
										{startMeetingLabel}
									</button>
								}
							/>
							<TooltipContent
								side="top"
								align="end"
								className="max-w-72 flex-col items-start text-left"
							>
								<p className="font-medium">Not open yet</p>
								<p className="text-background/80 mt-1 text-xs leading-relaxed">
									You can start shortly before the scheduled meeting time. If your notary has not
									joined within 10 minutes after you start, you may cancel as a notary no-show.
								</p>
							</TooltipContent>
						</Tooltip>
					</TooltipProvider>
				) : null
			) : null}
			{showKycHint ? (
				<span
					className="text-muted-foreground text-xs"
					title="Complete identity verification on your Profile first."
				>
					Verify identity on Profile to join
				</span>
			) : null}
			{rateControls}
			{invitee ? null : <ClientCancelAppointmentButton appointment={a} />}
		</>
	)

	const receiptDisclosure = showReceipt ? (
		<AppointmentPaymentReceiptDisclosure
			isConsultation={a.appointmentPurpose === "consultation"}
			appointmentId={a.id}
			appointmentTitle={a.title}
			status={a.status}
			variant="compact"
			presentation="dialog"
			className="w-full"
			billingArrangementFeePhp={a.quoteExternalPaidFeePhp}
		/>
	) : null

	const noticeFooter = hasFooterNotices ? (
		<div className={cn("border-t", isCalendar ? "mt-3 space-y-2 pt-3" : "mt-5 space-y-3 pt-5")}>
			{a.appliedSavedPaymentCredit ? (
				<AppointmentAppliedSavedPaymentNotice appointment={a} />
			) : null}
			{a.status === "cancelled" && a.activeReassignmentProposal ? (
				<AppointmentEnpChangeRequestPanel appointment={a} />
			) : null}
			{a.status === "cancelled" && a.refundRequestStatus ? (
				<AppointmentRefundStatusNotice status={a.refundRequestStatus} />
			) : a.status === "cancelled" ? (
				<AppointmentEnpCancelledPaymentNotice appointment={a} viewer="client" />
			) : null}
		</div>
	) : null

	const rateDialog = (
		<RateNotaryDialog
			open={rateOpen}
			onOpenChange={setRateOpen}
			appointmentId={a.id}
			enpId={a.enpId}
			enpName={a.enpName}
			onRated={() => setRatingTick(tick => tick + 1)}
		/>
	)

	if (isCalendar) {
		return (
			<>
				<BookingQuoteReviewDialog
					appointment={a}
					open={quoteReviewOpen}
					onOpenChange={setQuoteReviewOpen}
					onResponded={() => setQuoteReviewOpen(false)}
				/>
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
								{HIDE_SCHEDULE_TIMES ? null : (
									<>
										{format(parseISO(displayedScheduledAt), "h:mm a")}
										<span className="text-muted-foreground/50 mx-1.5" aria-hidden>
											·
										</span>
									</>
								)}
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
				{rateDialog}
			</>
		)
	}

	return (
		<>
			<article className={cn("px-5 py-5 sm:px-6 sm:py-6", isGrid && "flex h-full flex-col")}>
				<BookingQuoteReviewDialog
					appointment={a}
					open={quoteReviewOpen}
					onOpenChange={setQuoteReviewOpen}
					onResponded={() => setQuoteReviewOpen(false)}
				/>
				{isGrid ? (
					<>
						<div className="flex flex-1 flex-col gap-4">
							{statusBadge}
							<div className="min-w-0 flex-1 space-y-2">
								<p className="line-clamp-2 text-sm font-semibold">{a.enpName}</p>
								<p className="text-muted-foreground line-clamp-2 text-sm">{titleModeLine}</p>
								{HIDE_SCHEDULE_TIMES ? null : (
									<p className="text-muted-foreground text-sm">
										{format(parseISO(displayedScheduledAt), "MMM d, yyyy · h:mm a")}
									</p>
								)}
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
								{HIDE_SCHEDULE_TIMES ? null : (
									<p className="text-muted-foreground text-sm">
										{format(parseISO(displayedScheduledAt), "MMM d, yyyy · h:mm a")}
									</p>
								)}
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
			{rateDialog}
		</>
	)
}
