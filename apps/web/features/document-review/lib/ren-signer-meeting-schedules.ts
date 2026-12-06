import {
	areSignerSchedulesShared,
	nonEnpSessionSignerSlots,
	sessionUsesVideoMeeting,
	type Appointment,
	type DocumentReviewRequest,
	type SessionSignerRole,
	type SessionSignerSlot,
} from "@repo/contracts"

/** Matches backend `APPOINTMENT_SESSION_LEAD_MINUTES` default. */
export const MEETING_START_LEAD_MINUTES = 15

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

/** Shared when all non-ENP signer schedules match (ENP time is ignored for split). */
export function isSharedRenSignerSchedule(slots: SessionSignerSlot[]): boolean {
	if (slots.length === 0) return true
	return areSignerSchedulesShared(nonEnpSessionSignerSlots(slots))
}

/** Non-ENP signer slots in quote order, labelled "Client 1", "Client 2", "Witness 1", … */
export function labelNonEnpSignerSlots(slots: SessionSignerSlot[]): Array<{
	role: SessionSignerRole
	scheduledAt: string
	label: string
}> {
	const nonEnp = nonEnpSessionSignerSlots(slots)
	const principalCount = nonEnp.filter(s => s.role === "principal").length
	let principals = 0
	let witnesses = 0
	return nonEnp.map(slot => {
		if (slot.role === "witness") {
			witnesses += 1
			return { role: slot.role, scheduledAt: slot.scheduledAt, label: `Witness ${witnesses}` }
		}
		principals += 1
		return {
			role: slot.role,
			scheduledAt: slot.scheduledAt,
			label: principalCount > 1 ? `Client ${principals}` : "Client",
		}
	})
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
	const labelled = labelNonEnpSignerSlots(args.slots)
	return args.childAppointmentIds.map((childAppointmentId, index) => {
		const slot = labelled[index]
		return {
			childAppointmentId,
			role: slot?.role ?? "principal",
			scheduledAt: slot?.scheduledAt ?? "",
			label: slot?.label ?? "Client",
		}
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
	if (!sessionUsesVideoMeeting(args.sessionMode)) return false
	if (args.canStart === false) return false
	const scheduledMs = Date.parse(args.scheduledAt)
	if (!Number.isFinite(scheduledMs)) return false
	const nowMs = (args.now ?? new Date()).getTime()
	const startMs = scheduledMs - MEETING_START_LEAD_MINUTES * 60_000
	const endMs = scheduledMs + Math.max(0, args.durationMinutes) * 60_000
	return nowMs >= startMs && nowMs < endMs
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
