type GoogleCalendarConnectionStatus = "connected" | "reauthorize_required" | "disconnected" | null
type EnpWorkspaceKind = "personal" | "firm" | null

export type RawGoogleCalendarJob = {
	id: number
	appointment_id: string
	operation: "upsert" | "delete"
	idempotency_key: string
	status: "queued" | "processing" | "retry" | "complete" | "failed"
	attempts: number
	available_at: Date
	locked_at: Date | null
	last_error: string | null
	completed_at: Date | null
	created_at: Date
	updated_at: Date
}

export function mapClaimedGoogleCalendarJob(row: RawGoogleCalendarJob) {
	return {
		id: row.id,
		appointmentId: row.appointment_id,
		operation: row.operation,
		idempotencyKey: row.idempotency_key,
		status: row.status,
		attempts: row.attempts,
		availableAt: row.available_at,
		lockedAt: row.locked_at,
		lastError: row.last_error,
		completedAt: row.completed_at,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	}
}

export function isIndependentEnpCalendarSyncCandidate(input: {
	subOrgKind: EnpWorkspaceKind
	connectionStatus: GoogleCalendarConnectionStatus
}): boolean {
	return input.subOrgKind === "personal" && input.connectionStatus === "connected"
}

export function isEnpCalendarSyncCandidate(input: {
	subOrgKind: EnpWorkspaceKind
	connectionStatus: GoogleCalendarConnectionStatus
}): boolean {
	return (
		(input.subOrgKind === "personal" || input.subOrgKind === "firm") &&
		input.connectionStatus === "connected"
	)
}

export function shouldSyncAppointmentCalendarEvent(input: { hasChildMeetings: boolean }): boolean {
	return !input.hasChildMeetings
}
