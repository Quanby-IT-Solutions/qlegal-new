"use client"

import * as React from "react"

import type {
	Appointment,
	MeetingSignerParticipant,
	SessionSignerRole,
	SessionSignerSlot,
	SessionSigningMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { useMeetingSignerParticipantsQuery } from "@/features/appointments/api/meeting.hooks"
import { CorrectGuestInviteEmailDialog } from "@/features/appointments/components/correct-guest-invite-email-dialog"
import {
	InviteGuestDialog,
	type GuestInviteRole,
} from "@/features/appointments/components/meeting/invite-guest-dialog"
import {
	formatSignerScheduleLabel,
	labelNonEnpSignerSlots,
	roleLabelForSignerSchedule,
	splitRenSignerMeetings,
} from "@/features/document-review/lib/ren-signer-meeting-schedules"

function guestRoleForSignerSlot(role: SessionSignerSlot["role"]): GuestInviteRole | null {
	if (role === "principal") return "principal"
	if (role === "witness") return "witness"
	return null
}

type InviteRow = {
	key: string
	appointmentId: string
	label: string
	role: SessionSignerSlot["role"]
	scheduledAt: string
}

/**
 * The appointment's primary client already has access — do not offer a guest invite
 * for the first principal slot. Invite additional principals and witnesses only.
 */
function withoutBookingClient<T extends { role: SessionSignerSlot["role"] }>(rows: T[]): T[] {
	let skippedFirstPrincipal = false
	return rows.filter(row => {
		const guestRole = guestRoleForSignerSlot(row.role)
		if (!guestRole) return false
		if (guestRole === "principal" && !skippedFirstPrincipal) {
			skippedFirstPrincipal = true
			return false
		}
		return true
	})
}

type GuestInviteAppointment = Pick<
	Appointment,
	| "id"
	| "sessionMode"
	| "sessionSignerSlots"
	| "sessionSignerRoles"
	| "expectedSessionSignerCount"
	| "appointmentPurpose"
	| "status"
> & {
	signingMode?: SessionSigningMode
}

function rolesHaveExtraGuestSeat(roles: readonly SessionSignerRole[]): boolean {
	let principalCount = 0
	let witnessCount = 0
	for (const role of roles) {
		if (role === "principal") principalCount += 1
		else if (role === "witness") witnessCount += 1
	}
	return witnessCount > 0 || principalCount > 1
}

/**
 * A live count of two is ENP + the booking principal. Extra seats are a witness
 * or a second principal. Pre-signed count of two is ENP + one witness.
 */
function sessionHasExtraGuestSeat(appointment: GuestInviteAppointment): boolean {
	const slotRoles = (appointment.sessionSignerSlots ?? []).map(slot => slot.role)
	const declaredRoles = appointment.sessionSignerRoles ?? []
	if (slotRoles.length > 0 || declaredRoles.length > 0) {
		return rolesHaveExtraGuestSeat(slotRoles) || rolesHaveExtraGuestSeat(declaredRoles)
	}

	const count = appointment.expectedSessionSignerCount ?? 2
	if ((appointment.signingMode ?? "live") === "pre_signed") return count > 1
	return count > 2
}

export function AppointmentGuestInviteActions({
	appointment,
	childAppointmentIds = [],
}: {
	appointment: GuestInviteAppointment
	childAppointmentIds?: string[]
}) {
	const [inviteTarget, setInviteTarget] = React.useState<{
		appointmentId: string
		defaultRole: GuestInviteRole
		lockRole: boolean
		title: string
	} | null>(null)
	const [correctTarget, setCorrectTarget] = React.useState<{
		email: string
		roleLabel: string
	} | null>(null)

	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	const isActive = appointment.status === "confirmed" || appointment.status === "in_session"
	const isSplit = childAppointmentIds.length > 0
	const participantsQ = useMeetingSignerParticipantsQuery(
		!isConsultation && isActive && !isSplit ? appointment.id : undefined
	)

	if (isConsultation || !isActive) return null

	const slots = appointment.sessionSignerSlots ?? []
	const rows: InviteRow[] = isSplit
		? splitRenSignerMeetings({ slots, childAppointmentIds }).map(meeting => ({
				key: meeting.childAppointmentId,
				appointmentId: meeting.childAppointmentId,
				label: meeting.label,
				role: meeting.role,
				scheduledAt: meeting.scheduledAt,
			}))
		: labelNonEnpSignerSlots(slots).map((slot, index) => ({
				key: `${slot.label}-${index}`,
				appointmentId: appointment.id,
				label: slot.label,
				role: slot.role,
				scheduledAt: slot.scheduledAt,
			}))
	const inviteableRows = withoutBookingClient(rows)

	if (isSplit && inviteableRows.length === 0) return null
	if (inviteableRows.length === 0 && !sessionHasExtraGuestSeat(appointment)) return null

	const invitedGuests = ((participantsQ.data ?? []) as MeetingSignerParticipant[]).filter(
		p => p.role === "guest_signer"
	)
	const invitedWitnesses = invitedGuests.filter(guest => guest.intendedSignerRole === "witness")
	let invitedWitnessCursor = 0

	return (
		<>
			{inviteableRows.length > 0 ? (
				<div className="space-y-2 sm:col-span-2">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Guest invites
					</p>
					<ul className="space-y-2">
						{inviteableRows.map(row => {
							const guestRole = guestRoleForSignerSlot(row.role)!
							const roleLabel = roleLabelForSignerSchedule(row.role)
							const invitedWitness =
								row.role === "witness" ? invitedWitnesses[invitedWitnessCursor++] : undefined
							return (
								<li key={row.key} className="flex flex-wrap items-center justify-between gap-2">
									<span className="text-sm">
										<span className="font-medium">{row.label}</span>
										<span className="text-muted-foreground">
											{" "}
											· {invitedWitness ? "invited" : `invite as ${roleLabel}`}
											{row.scheduledAt && !HIDE_SCHEDULE_TIMES
												? ` · ${formatSignerScheduleLabel(row.scheduledAt)}`
												: ""}
										</span>
									</span>
									{invitedWitness ? (
										<span className="flex flex-wrap items-center gap-2">
											<span className="text-sm font-medium break-all">
												{invitedWitness.email}
											</span>
											{invitedWitness.pendingJoin ? (
												<Button
													type="button"
													variant="outline"
													size="sm"
													data-testid={`correct-guest-invite-${invitedWitness.email}`}
													onClick={() =>
														setCorrectTarget({
															email: invitedWitness.email,
															roleLabel: "Witness",
														})
													}
												>
													Correct email
												</Button>
											) : null}
										</span>
									) : (
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() =>
												setInviteTarget({
													appointmentId: row.appointmentId,
													defaultRole: guestRole,
													lockRole: true,
													title:
														guestRole === "principal"
															? `Invite Client for ${row.label}`
															: `Invite Witness for ${row.label}`,
												})
											}
										>
											Invite {guestRole === "principal" ? "Client" : "Witness"}
										</Button>
									)}
								</li>
							)
						})}
					</ul>
					{invitedGuests.length > 0 ? (
						<div className="space-y-1.5">
							<p className="text-muted-foreground text-xs">Invited</p>
							<ul className="space-y-1">
								{invitedGuests.map(guest => (
									<li
										key={guest.userId}
										className="flex flex-wrap items-center justify-between gap-2 text-sm"
									>
										<span className="flex flex-wrap items-center gap-2">
											<span className="font-medium break-all">
												{guest.pendingJoin ? guest.email : guest.displayName}
											</span>
											{guest.intendedSignerRole ? (
												<Badge variant="secondary">
													{guest.intendedSignerRole === "principal" ? "Client" : "Witness"}
												</Badge>
											) : null}
											{guest.pendingJoin ? (
												<Badge variant="outline">No account yet</Badge>
											) : null}
										</span>
										{guest.pendingJoin ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												data-testid={`correct-guest-invite-list-${guest.email}`}
												onClick={() =>
													setCorrectTarget({
														email: guest.email,
														roleLabel:
															guest.intendedSignerRole === "principal" ? "Client" : "Witness",
													})
												}
											>
												Correct email
											</Button>
										) : null}
									</li>
								))}
							</ul>
						</div>
					) : null}
					<p className="text-muted-foreground text-xs leading-relaxed">
						{isSplit
							? "Invite witnesses for later signer meetings now — they do not need to wait for that schedule window. The email includes the meeting time; guests join with the link when you start that meeting. The primary client does not need an invite."
							: "Invite everyone now so you can add them as signers on the document in the first sitting. Each email includes that signer's own time, and they can only join from then. The primary client does not need an invite. Invitees need an account before you can add them as signers."}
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
					description="Send the invite now even if this signer’s time is later. Their role is saved with the invite and used when you add them as signers on the document."
				/>
			) : null}

			{correctTarget ? (
				<CorrectGuestInviteEmailDialog
					open
					onOpenChange={open => {
						if (!open) setCorrectTarget(null)
					}}
					appointmentId={appointment.id}
					currentEmail={correctTarget.email}
					roleLabel={correctTarget.roleLabel}
				/>
			) : null}
		</>
	)
}
