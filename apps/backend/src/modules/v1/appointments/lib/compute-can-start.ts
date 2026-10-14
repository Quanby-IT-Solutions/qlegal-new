/** Whether a confirmed appointment may be started in the schedule window. */
/** Schema default for `appointments.duration_minutes`; used when a row carries no usable duration. */
export const DEFAULT_APPOINTMENT_DURATION_MINUTES = 60

/**
 * When an appointment's scheduled window closes: `scheduledAt + durationMinutes`.
 * The same end `computeCanStart` uses. A missing or non-positive duration falls back to the
 * schema default so a malformed row still has an end.
 */
export function scheduledSessionEnd(
	scheduledAt: Date,
	durationMinutes: number | null | undefined
): Date {
	const minutes =
		typeof durationMinutes === "number" && Number.isFinite(durationMinutes) && durationMinutes > 0
			? durationMinutes
			: DEFAULT_APPOINTMENT_DURATION_MINUTES
	return new Date(scheduledAt.getTime() + minutes * 60_000)
}

export function computeCanStart(args: {
	status: string
	scheduledAt: Date
	durationMinutes: number
	now: Date
	leadMinutes: number
	/** Consultation can start any time after confirm until the scheduled window ends. */
	appointmentPurpose?: "notarization" | "consultation" | null
}): boolean {
	if (args.status !== "confirmed") return false
	const endMs = args.scheduledAt.getTime() + args.durationMinutes * 60_000
	const t = args.now.getTime()
	if (t >= endMs) return false
	if ((args.appointmentPurpose ?? "notarization") === "consultation") {
		return true
	}
	const startMs = args.scheduledAt.getTime() - args.leadMinutes * 60_000
	return t >= startMs
}

/** Earliest time ENP may start (scheduledAt − lead). */
export function meetingStartWindowOpensAt(scheduledAt: Date, leadMinutes: number): Date {
	return new Date(scheduledAt.getTime() - Math.max(0, leadMinutes) * 60_000)
}

export function formatRenMeetingStartBlockedMessage(args: {
	scheduledAt: Date
	durationMinutes: number
	now: Date
	leadMinutes: number
	appointmentPurpose?: "notarization" | "consultation" | null
}): string {
	const closesAt = new Date(args.scheduledAt.getTime() + args.durationMinutes * 60_000)
	const label = (d: Date) =>
		d.toLocaleString(undefined, {
			dateStyle: "medium",
			timeStyle: "short",
		})
	if ((args.appointmentPurpose ?? "notarization") === "consultation") {
		if (args.now.getTime() >= closesAt.getTime()) {
			return `This consultation’s scheduled window ended at ${label(closesAt)}. Reschedule to continue.`
		}
		return "This consultation is outside its scheduled window."
	}
	const opensAt = meetingStartWindowOpensAt(args.scheduledAt, args.leadMinutes)
	if (args.now.getTime() < opensAt.getTime()) {
		return `This meeting opens at ${label(opensAt)}. You can start shortly before the scheduled signing time.`
	}
	if (args.now.getTime() >= closesAt.getTime()) {
		return `This meeting’s scheduled window ended at ${label(closesAt)}. Reschedule or open the correct signer meeting.`
	}
	return "This meeting is outside its scheduled start window."
}
