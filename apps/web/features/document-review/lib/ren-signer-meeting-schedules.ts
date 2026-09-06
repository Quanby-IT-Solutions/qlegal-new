import {
	areNonEnpSignerSchedulesShared,
	nonEnpSessionSignerSlots,
	type Appointment,
	type DocumentReviewRequest,
	type SessionSignerRole,
	type SessionSignerSlot,
} from "@repo/contracts"

import { canEnpStartVideoMeeting } from "@/features/appointments/lib/meeting-access"

export function roleLabelForSignerSchedule(role: SessionSignerRole): string {
	if (role === "enp") return "ENP"
	if (role === "principal") return "Client"
	return "Witness"
}

export function formatSignerScheduleLabel(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

/** Prefer review-level slots, then file-level, then appointment slots. */
export function resolveReviewSessionSignerSlots(args: {
	request: Pick<DocumentReviewRequest, "sessionSignerSlots" | "files">
	appointment?: Pick<Appointment, "sessionSignerSlots"> | null
}): SessionSignerSlot[] {
	if (args.request.sessionSignerSlots?.length) return args.request.sessionSignerSlots
	for (const file of args.request.files) {
		if (file.sessionSignerSlots?.length) return file.sessionSignerSlots
	}
	if (args.appointment?.sessionSignerSlots?.length) {
		return args.appointment.sessionSignerSlots
	}
	return []
}

export function isSharedRenSignerSchedule(slots: SessionSignerSlot[]): boolean {
	if (slots.length === 0) return true
	return areNonEnpSignerSchedulesShared(slots)
}

export function splitRenSignerMeetings(args: {
	slots: SessionSignerSlot[]
	childAppointmentIds: string[]
}): Array<{
	childAppointmentId: string
	role: SessionSignerRole
	scheduledAt: string
	label: string
}> {
	const nonEnp = nonEnpSessionSignerSlots(args.slots)
	return args.childAppointmentIds.map((childAppointmentId, index) => {
		const slot = nonEnp[index]
		const role = slot?.role ?? "principal"
		const scheduledAt = slot?.scheduledAt ?? ""
		const ordinal =
			role === "witness"
				? nonEnp.slice(0, index + 1).filter(s => s.role === "witness").length
				: nonEnp.slice(0, index + 1).filter(s => s.role === "principal").length
		const label =
			role === "witness"
				? `Witness ${ordinal}`
				: nonEnp.filter(s => s.role === "principal").length > 1
					? `Client ${ordinal}`
					: "Client"
		return { childAppointmentId, role, scheduledAt, label }
	})
}

export function canStartRenMeetingFromSchedule(args: {
	sessionMode: Appointment["sessionMode"]
	scheduledAt: string
	durationMinutes: number
	/** When known from the appointment API; defaults to trusting the local window. */
	canStart?: boolean
	now?: Date
}): boolean {
	if (!args.scheduledAt.trim()) return false
	return canEnpStartVideoMeeting(
		{
			status: "confirmed",
			sessionMode: args.sessionMode,
			scheduledAt: args.scheduledAt,
			durationMinutes: args.durationMinutes,
			canStart: args.canStart ?? true,
		},
		args.now
	)
}

export function startRenSignerMeetingLabel(label: string): string {
	return `Start ${label} meeting`
}

/** Child REN meeting CTA label from appointment slots (`[enp, signer]`). */
export function childRenMeetingStartLabel(
	slots: SessionSignerSlot[] | null | undefined
): string | null {
	const nonEnp = nonEnpSessionSignerSlots(slots ?? [])
	if (nonEnp.length !== 1) return null
	const role = nonEnp[0]!.role
	return startRenSignerMeetingLabel(role === "witness" ? "Witness" : "Client")
}
