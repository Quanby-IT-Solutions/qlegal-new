/** LiveKit bills connection time in whole minutes (rounded up). */
export function billableMinutesFromSeconds(durationSeconds: number): number {
	if (durationSeconds <= 0) return 0
	return Math.ceil(durationSeconds / 60)
}

export function billableMinutesFromDateRange(start: Date, end: Date): number {
	const ms = end.getTime() - start.getTime()
	if (ms <= 0) return 0
	return billableMinutesFromSeconds(Math.ceil(ms / 1000))
}

/**
 * Egress minutes billed for a room: the minutes of segments that already ended (each segment is
 * rounded up on its own) plus the current segment once it has a start and a stop. Counting the
 * ended segments separately is what keeps a second segment, or a rescheduled meeting's, from
 * replacing the first one's minutes.
 */
export function totalEgressBillableMinutes(args: {
	priorMinutes: number | null | undefined
	startedAt: Date | null | undefined
	stoppedAt: Date | null | undefined
}): number {
	const prior = Math.max(0, Math.floor(Number(args.priorMinutes) || 0))
	if (!args.startedAt || !args.stoppedAt) return prior
	return prior + billableMinutesFromDateRange(args.startedAt, args.stoppedAt)
}
