/** Whether a confirmed appointment may be started in the schedule window. */
export function computeCanStart(args: {
	status: string
	scheduledAt: Date
	durationMinutes: number
	now: Date
	leadMinutes: number
}): boolean {
	if (args.status !== "confirmed") return false
	const startMs = args.scheduledAt.getTime() - args.leadMinutes * 60_000
	const endMs = args.scheduledAt.getTime() + args.durationMinutes * 60_000
	const t = args.now.getTime()
	return t >= startMs && t < endMs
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
}): string {
	const opensAt = meetingStartWindowOpensAt(args.scheduledAt, args.leadMinutes)
	const closesAt = new Date(args.scheduledAt.getTime() + args.durationMinutes * 60_000)
	const label = (d: Date) =>
		d.toLocaleString(undefined, {
			dateStyle: "medium",
			timeStyle: "short",
		})
	if (args.now.getTime() < opensAt.getTime()) {
		return `This meeting opens at ${label(opensAt)}. You can start shortly before the scheduled signing time.`
	}
	if (args.now.getTime() >= closesAt.getTime()) {
		return `This meeting’s scheduled window ended at ${label(closesAt)}. Reschedule or open the correct signer meeting.`
	}
	return "This meeting is outside its scheduled start window."
}
