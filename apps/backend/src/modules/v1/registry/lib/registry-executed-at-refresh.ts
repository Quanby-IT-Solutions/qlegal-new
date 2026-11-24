/**
 * Book-maintenance may re-sync signature dates only for live or ended meetings.
 * Cancelled / declined / quote-only appointments must keep their reserved book date —
 * using `new Date()` there moves October ENB rows into later monthly books.
 */
export function shouldRefreshRegistryExecutedAt(
	status: string
): status is "ended" | "in_session" {
	return status === "ended" || status === "in_session"
}

/**
 * Meeting populate/sync must not run for cancelled bookings — it overwrites
 * `executedAt` and can move reserved Doc Nos into the wrong monthly book.
 */
export function shouldSyncRegistryActsFromMeeting(status: string): boolean {
	return status !== "cancelled" && status !== "declined"
}
