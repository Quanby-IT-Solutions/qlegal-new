"use client"

import * as React from "react"
import { useQueries, type UseQueryResult } from "@tanstack/react-query"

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
import { orpc } from "@/services/orpc/client"
import { CorrectEmailButton } from "@/features/appointments/components/correct-email-button"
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

/** Stable `useQueries` result: each meeting's signer participants (TanStack memoizes it). */
function combineParticipantQueries(results: ReadonlyArray<Pick<UseQueryResult, "data">>): unknown[] {
	return results.map(result => result.data)
}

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

type InvitedGuestRow = MeetingSignerParticipant & { appointmentId: string }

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

function roleLabelForGuest(guest: MeetingSignerParticipant): string {
	return guest.intendedSignerRole === "principal" ? "Client" : "Witness"
}

function InvitedGuestsList({
	guests,
	onCorrect,
}: {
	guests: InvitedGuestRow[]
	onCorrect: (guest: InvitedGuestRow) => void
}) {
	if (guests.length === 0) return null
	return (
		<div className="space-y-1.5">
			<p className="text-muted-foreground text-xs">Invited</p>
			<ul className="space-y-1">
				{guests.map(guest => (
					<li
						key={`${guest.appointmentId}-${guest.userId}-${guest.email}`}
						className="flex flex-wrap items-center justify-between gap-2 text-sm"
					>
						<span className="flex flex-wrap items-center gap-2">
							<span className="font-medium break-all">
								{guest.pendingJoin ? guest.email : `${guest.displayName} · ${guest.email}`}
							</span>
							{guest.intendedSignerRole ? (
								<Badge variant="secondary">{roleLabelForGuest(guest)}</Badge>
							) : null}
							{guest.pendingJoin ? (
								<Badge variant="outline">No account yet</Badge>
							) : (
								<Badge variant="outline">Invited</Badge>
							)}
						</span>
						{/* Account-linked invites still need Edit until they open the invite. */}
						<CorrectEmailButton
							data-testid={`correct-guest-invite-list-${guest.email}`}
							title={`Edit email for ${guest.email}`}
							onClick={() => onCorrect(guest)}
						/>
					</li>
				))}
			</ul>
		</div>
	)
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
		appointmentId: string
		email: string
		roleLabel: string
	} | null>(null)

	const isConsultation = (appointment.appointmentPurpose ?? "notarization") === "consultation"
	const isActive = appointment.status === "confirmed" || appointment.status === "in_session"
	const isSplit = childAppointmentIds.length > 0
	const participantMeetingIds = React.useMemo(() => {
		if (!isActive || isConsultation) return [] as string[]
		if (isSplit) return childAppointmentIds.filter(Boolean)
		return [appointment.id]
	}, [appointment.id, childAppointmentIds, isActive, isConsultation, isSplit])

	const participantQueries = useQueries({
		queries: participantMeetingIds.map(meetingId => ({
			...(orpc as any).session.listMeetingSignerParticipants.queryOptions({
				input: { meetingId },
			}),
			enabled: Boolean(meetingId),
			staleTime: 5 * 1000,
		})),
		combine: combineParticipantQueries,
	})

	const invitedGuests = React.useMemo(() => {
		const out: InvitedGuestRow[] = []
		participantQueries.forEach((data, index) => {
			const meetingId = participantMeetingIds[index]
			if (!meetingId || !Array.isArray(data)) return
			for (const participant of data as MeetingSignerParticipant[]) {
				if (participant.role !== "guest_signer") continue
				out.push({ ...participant, appointmentId: meetingId })
			}
		})
		return out
	}, [participantMeetingIds, participantQueries])

	const invitedWitnessesByAppointment = React.useMemo(() => {
		const map = new Map<string, InvitedGuestRow[]>()
		for (const guest of invitedGuests) {
			if (guest.intendedSignerRole !== "witness") continue
			const list = map.get(guest.appointmentId) ?? []
			list.push(guest)
			map.set(guest.appointmentId, list)
		}
		return map
	}, [invitedGuests])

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

	const witnessCursorByAppointment = new Map<string, number>()

	function openCorrect(
		guest: Pick<InvitedGuestRow, "appointmentId" | "email" | "intendedSignerRole">
	) {
		setCorrectTarget({
			appointmentId: guest.appointmentId,
			email: guest.email,
			roleLabel: guest.intendedSignerRole === "principal" ? "Client" : "Witness",
		})
	}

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
							const witnessesForMeeting = invitedWitnessesByAppointment.get(row.appointmentId) ?? []
							const witnessIndex = witnessCursorByAppointment.get(row.appointmentId) ?? 0
							const invitedWitness =
								row.role === "witness" ? witnessesForMeeting[witnessIndex] : undefined
							if (row.role === "witness") {
								witnessCursorByAppointment.set(row.appointmentId, witnessIndex + 1)
							}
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
											<span className="text-sm font-medium break-all">{invitedWitness.email}</span>
											<CorrectEmailButton
												data-testid={`correct-guest-invite-${invitedWitness.email}`}
												title={`Edit email for ${invitedWitness.email}`}
												onClick={() => openCorrect(invitedWitness)}
											/>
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
					<InvitedGuestsList guests={invitedGuests} onCorrect={openCorrect} />
					<p className="text-muted-foreground text-xs leading-relaxed">
						{isSplit
							? "Invite witnesses for later signer meetings now — they do not need to wait for that schedule window. The email includes the meeting time; guests join with the link when you start that meeting. The primary client does not need an invite."
							: "Invite everyone now so you can add them as signers on the document in the first sitting. Each email includes that signer's own time, and they can only join from then. The primary client does not need an invite. Invitees need an account before you can add them as signers."}
					</p>
				</div>
			) : (
				<div className="space-y-2 sm:col-span-2">
					<div className="flex flex-wrap items-center gap-2">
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
					<InvitedGuestsList guests={invitedGuests} onCorrect={openCorrect} />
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
					appointmentId={correctTarget.appointmentId}
					currentEmail={correctTarget.email}
					roleLabel={correctTarget.roleLabel}
				/>
			) : null}
		</>
	)
}
