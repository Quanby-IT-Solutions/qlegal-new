"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { format, parseISO } from "date-fns"

import type { Appointment, UserProfile } from "@repo/contracts"

import { EmptyState, ErrorState, LoadingState } from "@/core/components/shared-states"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import {
	NOTARIZATION_TYPE_LABELS,
	SESSION_MODE_LABELS,
	STATUS_LABELS,
	type AppointmentStatus,
} from "../lib/labels"
import { canAccessMeetingLobby } from "../lib/meeting-access"
import { AppointmentAppliedSavedPaymentNotice } from "./appointment-applied-saved-payment-notice"
import { AppointmentEnpCancelledPaymentNotice } from "./appointment-enp-cancelled-payment-notice"
import { AppointmentEnpChangeRequestPanel } from "./appointment-enp-change-request-panel"
import { AppointmentPaymentReceiptDisclosure } from "./appointment-payment-receipt-disclosure"
import { AppointmentQuotePaymentHoldNotice } from "./appointment-quote-payment-hold-notice"
import { AppointmentRefundStatusNotice } from "./appointment-refund-status-notice"
import { BookingQuoteReviewDialog } from "./booking-quote-review-dialog"
import { ClientCancelAppointmentButton } from "./client-cancel-appointment-button"
import { SplitRenChildMeetingActions } from "@/features/document-review/components/split-ren-child-meeting-actions"
import {
	formatSignerScheduleLabel,
	roleLabelForSignerSchedule,
	splitRenSignerMeetings,
} from "@/features/document-review/lib/ren-signer-meeting-schedules"
import { AppointmentGuestInviteActions } from "./appointment-guest-invite-actions"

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

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatAppointmentDate(iso: string): string {
	return format(parseISO(iso), "MMM d, yyyy · h:mm a")
}

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div className="space-y-1">
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
			<div className="text-sm font-medium">{value}</div>
		</div>
	)
}

function AppointmentStatusSummary({ appointment }: { appointment: Appointment }) {
	const quoteTotal =
		typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0
			? formatPhp(appointment.quoteTotalPhp)
			: null

	if (appointment.status === "quote_sent") {
		return (
			<>
				<CardTitle>Quote ready</CardTitle>
				<CardDescription>
					{quoteTotal ? `${quoteTotal} is ready for review.` : "Review the notary quote."}
				</CardDescription>
				{appointment.quoteNotes ? (
					<p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
						{appointment.quoteNotes}
					</p>
				) : null}
			</>
		)
	}

	if (appointment.status === "confirmed") {
		return (
			<>
				<CardTitle>Appointment confirmed</CardTitle>
				<CardDescription>
					{appointment.confirmedAt
						? `Confirmed ${formatAppointmentDate(appointment.confirmedAt)}.`
						: "Your appointment is confirmed."}
				</CardDescription>
			</>
		)
	}

	if (appointment.status === "in_session") {
		return (
			<>
				<CardTitle>Session in progress</CardTitle>
				<CardDescription>Return to the lobby when the meeting is active.</CardDescription>
			</>
		)
	}

	if (appointment.status === "ended") {
		return (
			<>
				<CardTitle>Appointment complete</CardTitle>
				<CardDescription>
					Receipts and completed payment details are available here.
				</CardDescription>
			</>
		)
	}

	if (appointment.status === "cancelled") {
		return (
			<>
				<CardTitle>Appointment cancelled</CardTitle>
				<CardDescription>
					{appointment.declineReason ?? "This appointment is no longer active."}
				</CardDescription>
			</>
		)
	}

	if (appointment.status === "declined") {
		return (
			<>
				<CardTitle>Request declined</CardTitle>
				<CardDescription>
					{appointment.declineReason ?? "The notary declined this appointment request."}
				</CardDescription>
			</>
		)
	}

	return (
		<>
			<CardTitle>Waiting for notary review</CardTitle>
			<CardDescription>
				Your notary will review the appointment and send the next step.
			</CardDescription>
		</>
	)
}

export function AppointmentDetailPageContent({ appointmentId }: { appointmentId: string }) {
	const appointmentQ = useAppointmentQuery(appointmentId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const [quoteReviewOpen, setQuoteReviewOpen] = React.useState(false)

	React.useEffect(() => {
		if (appointmentQ.data?.status !== "confirmed") return
		const intervalId = window.setInterval(() => {
			void appointmentQ.refetch()
		}, 10_000)
		return () => window.clearInterval(intervalId)
	}, [appointmentQ])

	if (appointmentQ.isPending) {
		return <LoadingState message="Loading appointment..." />
	}

	if (appointmentQ.isError) {
		return (
			<ErrorState
				message="Could not load this appointment."
				onRetry={() => void appointmentQ.refetch()}
			/>
		)
	}

	const appointment = appointmentQ.data
	if (!appointment) {
		return (
			<EmptyState
				title="Appointment not found"
				message="This appointment may have been removed or is not available to your account."
			/>
		)
	}

	const usesMeetingLobby = canAccessMeetingLobby(appointment)
	const isEnpForAppointment = Boolean(profile?.id && appointment.enpId === profile.id)
	const meetingStarted = appointment.status === "in_session" && appointment.canRejoin
	const childAppointmentIds = appointment.childAppointmentIds ?? []
	const hasSplitRenChildren = childAppointmentIds.length > 0
	const splitMeetings = hasSplitRenChildren
		? splitRenSignerMeetings({
				slots: appointment.sessionSignerSlots ?? [],
				childAppointmentIds,
			})
		: []
	const startWindowOpen = appointment.canStart === true
	const showStartAction =
		usesMeetingLobby &&
		appointment.status === "confirmed" &&
		isEnpForAppointment &&
		kycVerified &&
		startWindowOpen &&
		!hasSplitRenChildren
	const showPrepareLobbyAction =
		usesMeetingLobby &&
		appointment.status === "confirmed" &&
		isEnpForAppointment &&
		kycVerified &&
		!startWindowOpen &&
		!hasSplitRenChildren
	const showJoinAction =
		usesMeetingLobby && meetingStarted && kycVerified && !hasSplitRenChildren
	const showWaitingForEnp =
		usesMeetingLobby &&
		appointment.status === "confirmed" &&
		!isEnpForAppointment &&
		kycVerified &&
		!hasSplitRenChildren
	const showSplitRenActions =
		hasSplitRenChildren &&
		isEnpForAppointment &&
		kycVerified &&
		(appointment.status === "confirmed" || appointment.status === "in_session")
	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	const showGuestInviteActions =
		usesMeetingLobby &&
		isEnpForAppointment &&
		kycVerified &&
		!isConsultation &&
		(appointment.status === "confirmed" || appointment.status === "in_session")
	const showKycHint = usesMeetingLobby && !kycVerified
	const showAppointmentListLink =
		appointment.status !== "confirmed" && appointment.status !== "in_session"
	const documentsLabel = `${appointment.documentsCount} ${
		appointment.documentsCount === 1 ? "document" : "documents"
	}`
	const headerScheduleLabel = hasSplitRenChildren
		? "Separate signer meetings"
		: formatAppointmentDate(appointment.scheduledAt)

	return (
		<div className="space-y-5">
			<BookingQuoteReviewDialog
				appointment={appointment}
				open={quoteReviewOpen}
				onOpenChange={setQuoteReviewOpen}
				onResponded={() => setQuoteReviewOpen(false)}
			/>

			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-2">
					{showAppointmentListLink ? (
						<Link
							href={"/appointments" as Route}
							className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2")}
						>
							Back to appointment list
						</Link>
					) : null}
					<div className="space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="text-2xl leading-tight font-semibold">{appointment.title}</h1>
							{isConsultation ? <Badge variant="outline">Consultation</Badge> : null}
							<Badge variant={STATUS_VARIANT[appointment.status]}>
								{STATUS_LABELS[appointment.status]}
							</Badge>
							{appointment.status === "confirmed" ? (
								<AppointmentQuotePaymentHoldNotice
									appointmentId={appointment.id}
									status={appointment.status}
								/>
							) : null}
						</div>
						<p className="text-muted-foreground text-sm">{headerScheduleLabel}</p>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{appointment.status === "quote_sent" ? (
						<Button type="button" onClick={() => setQuoteReviewOpen(true)}>
							Review quote
						</Button>
					) : null}
					{showStartAction ? (
						<Link
							href={`/appointments/${appointment.id}/lobby` as Route}
							className={buttonVariants()}
						>
							Start meeting
						</Link>
					) : null}
					{showPrepareLobbyAction ? (
						<>
							<Button type="button" disabled title="Start opens shortly before the scheduled signing time.">
								Start meeting
							</Button>
							<Link
								href={`/appointments/${appointment.id}/lobby` as Route}
								className={buttonVariants({ variant: "outline" })}
							>
								Prepare lobby
							</Link>
						</>
					) : null}
					{showJoinAction ? (
						<Link
							href={`/appointments/${appointment.id}/lobby` as Route}
							className={buttonVariants()}
						>
							Join meeting
						</Link>
					) : null}
					{showSplitRenActions ? (
						<SplitRenChildMeetingActions
							childAppointmentIds={childAppointmentIds}
							slots={appointment.sessionSignerSlots ?? []}
						/>
					) : null}
					{showWaitingForEnp ? (
						<span className="text-muted-foreground text-xs">Waiting for ENP to start</span>
					) : null}
					{showKycHint ? (
						<span className="text-muted-foreground text-xs">
							Verify identity on Profile to join
						</span>
					) : null}
					<ClientCancelAppointmentButton appointment={appointment} />
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-[1.4fr_0.9fr]">
				<Card>
					<CardHeader>
						<AppointmentStatusSummary appointment={appointment} />
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2">
						<DetailItem label="Notary" value={appointment.enpName} />
						<DetailItem label="Client" value={appointment.clientName} />
						<DetailItem label="Session" value={SESSION_MODE_LABELS[appointment.sessionMode]} />
						<DetailItem
							label="Notarization"
							value={
								isConsultation
									? "Consultation"
									: NOTARIZATION_TYPE_LABELS[appointment.notarizationType]
							}
						/>
						{hasSplitRenChildren ? (
							<div className="space-y-2 sm:col-span-2">
								<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
									Signer schedules
								</p>
								<ul className="space-y-1.5">
									{splitMeetings.map(meeting => (
										<li key={meeting.childAppointmentId} className="text-sm">
											<span className="font-medium">
												{roleLabelForSignerSchedule(meeting.role)}
											</span>
											<span className="text-muted-foreground">
												{" "}
												·{" "}
												{meeting.scheduledAt
													? formatSignerScheduleLabel(meeting.scheduledAt)
													: "Schedule pending"}
											</span>
										</li>
									))}
								</ul>
								<p className="text-muted-foreground text-xs leading-relaxed">
									You sign last in each signer meeting.
								</p>
							</div>
						) : (
							<DetailItem
								label="Schedule"
								value={formatAppointmentDate(appointment.scheduledAt)}
							/>
						)}
						{showGuestInviteActions ? (
							<AppointmentGuestInviteActions
								appointment={appointment}
								childAppointmentIds={childAppointmentIds}
							/>
						) : null}
						<DetailItem label="Documents" value={documentsLabel} />
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Payment and changes</CardTitle>
						<CardDescription>Current payment, receipt, and notary change status.</CardDescription>
					</CardHeader>
					<CardContent className="space-y-3">
						{appointment.appliedSavedPaymentCredit ? (
							<AppointmentAppliedSavedPaymentNotice appointment={appointment} />
						) : null}
						{appointment.status === "cancelled" && appointment.activeReassignmentProposal ? (
							<AppointmentEnpChangeRequestPanel appointment={appointment} />
						) : null}
						{appointment.status === "cancelled" && appointment.refundRequestStatus ? (
							<AppointmentRefundStatusNotice status={appointment.refundRequestStatus} />
						) : appointment.status === "cancelled" ? (
							<AppointmentEnpCancelledPaymentNotice appointment={appointment} />
						) : null}
						{appointment.status === "ended" ? (
							<AppointmentPaymentReceiptDisclosure
								appointmentId={appointment.id}
								appointmentTitle={appointment.title}
								status={appointment.status}
								variant="compact"
								presentation="dialog"
								className="w-full"
							/>
						) : null}
						{!appointment.appliedSavedPaymentCredit &&
						appointment.status !== "cancelled" &&
						appointment.status !== "ended" ? (
							<p className="text-muted-foreground text-sm leading-relaxed">
								No payment changes are recorded for this appointment yet.
							</p>
						) : null}
					</CardContent>
				</Card>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Documents</CardTitle>
					<CardDescription>{documentsLabel} attached to this appointment.</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-sm leading-relaxed">
						{documentsLabel} currently attached for this appointment.
					</p>
				</CardContent>
			</Card>
		</div>
	)
}
