/** Resume a paused deadline. Restarts the window when the extended instant is already past. */
export function resumeDeadlineAfterHold(
	previous: Date | null,
	heldMs: number,
	now: Date,
	windowMs: number
): Date | null {
	if (!previous) return null
	const extended = new Date(previous.getTime() + heldMs)
	if (extended.getTime() > now.getTime()) return extended
	return new Date(now.getTime() + windowMs)
}
