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
