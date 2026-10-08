"use client"

import * as React from "react"

import type { Appointment, SessionSignerSlot } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import {
	InviteGuestDialog,
	type GuestInviteRole,
} from "@/features/appointments/components/meeting/invite-guest-dialog"
import {
	formatSignerScheduleLabel,
	roleLabelForSignerSchedule,
	splitRenSignerMeetings,
} from "@/features/document-review/lib/ren-signer-meeting-schedules"

function guestRoleForSignerSlot(role: SessionSignerSlot["role"]): GuestInviteRole | null {
	if (role === "principal") return "principal"
	if (role === "witness") return "witness"
	return null
}

export function AppointmentGuestInviteActions({
	appointment,
	childAppointmentIds = [],
}: {
	appointment: Pick<
		Appointment,
		"id" | "sessionMode" | "sessionSignerSlots" | "appointmentPurpose" | "status"
	>
	childAppointmentIds?: string[]
}) {
	const [inviteTarget, setInviteTarget] = React.useState<{
		appointmentId: string
		defaultRole: GuestInviteRole
		lockRole: boolean
		title: string
	} | null>(null)

	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	if (isConsultation) return null
	if (appointment.status !== "confirmed" && appointment.status !== "in_session") return null

	const splitMeetings = childAppointmentIds.length
		? splitRenSignerMeetings({
				slots: appointment.sessionSignerSlots ?? [],
				childAppointmentIds,
			})
		: []

	/**
	 * The appointment's primary client already has access — do not offer a guest invite
	 * for the first principal/client meeting. Invite additional principals and witnesses only.
	 */
	let skippedFirstPrincipal = false
	const inviteableSplitMeetings = splitMeetings.filter(meeting => {
		const guestRole = guestRoleForSignerSlot(meeting.role)
		if (!guestRole) return false
		if (guestRole === "principal" && !skippedFirstPrincipal) {
			skippedFirstPrincipal = true
			return false
		}
		return true
	})

	if (splitMeetings.length > 0 && inviteableSplitMeetings.length === 0) {
		return null
	}

	return (
		<>
			{inviteableSplitMeetings.length > 0 ? (
				<div className="space-y-2 sm:col-span-2">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Guest invites
					</p>
					<ul className="space-y-2">
						{inviteableSplitMeetings.map(meeting => {
							const guestRole = guestRoleForSignerSlot(meeting.role)!
							const roleLabel = roleLabelForSignerSchedule(meeting.role)
							return (
								<li
									key={meeting.childAppointmentId}
									className="flex flex-wrap items-center justify-between gap-2"
								>
									<span className="text-sm">
										<span className="font-medium">{meeting.label}</span>
										<span className="text-muted-foreground">
											{" "}
											· invite as {roleLabel}
											{meeting.scheduledAt && !HIDE_SCHEDULE_TIMES
												? ` · ${formatSignerScheduleLabel(meeting.scheduledAt)}`
												: ""}
										</span>
									</span>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() =>
											setInviteTarget({
												appointmentId: meeting.childAppointmentId,
												defaultRole: guestRole,
												lockRole: true,
												title:
													guestRole === "principal"
														? `Invite Client for ${meeting.label}`
														: `Invite Witness for ${meeting.label}`,
											})
										}
									>
										Invite {guestRole === "principal" ? "Client" : "Witness"}
									</Button>
								</li>
							)
						})}
					</ul>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Invite witnesses for later signer meetings now — they do not need to wait for that
						schedule window. The email includes the meeting time; guests join with the link when you
						start that meeting. The primary client does not need an invite.
					</p>
				</div>
			) : (
				<div className="flex flex-wrap items-center gap-2 sm:col-span-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() =>
							setInviteTarget({
								appointmentId: appointment.id,
								defaultRole: "witness",
								lockRole: false,
								title: "Invite Witness or Principal",
							})
						}
					>
						Invite Witness / Principal
					</Button>
					<p className="text-muted-foreground text-xs leading-relaxed">
						Email guests anytime after confirmation — before the meeting start window is fine.
					</p>
				</div>
			)}

			{inviteTarget ? (
				<InviteGuestDialog
					appointmentId={inviteTarget.appointmentId}
					open
					onOpenChange={open => {
						if (!open) setInviteTarget(null)
					}}
					defaultRole={inviteTarget.defaultRole}
					lockRole={inviteTarget.lockRole}
					sessionMode={appointment.sessionMode}
					title={inviteTarget.title}
					description="Send the invite now even if this signer’s meeting is on a later schedule. Their role is saved with the invite and used when you add them as signers on the document."
				/>
			) : null}
		</>
	)
}
