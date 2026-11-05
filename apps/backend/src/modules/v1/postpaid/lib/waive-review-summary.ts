import { APPOINTMENT_QREDIT_CHARGE_TYPES } from "@/modules/v1/tokens/lib/qredit-charge-summary"

export type WaiveReviewSummaryInput = {
	/** Ledger entry type of the charge being waived. */
	entryType: string
	/** Human label for the charge (e.g. "Storage upgrade"). */
	chargeLabel: string
	appointment: {
		status: string
		cancelledBy: string | null
		cancelReasonCode: string | null
	} | null
	sessionRoom: {
		startedAt: Date
		endedAt: Date | null
	} | null
	participants: {
		participantUserId: string
		durationSeconds: number | null
	}[]
}

const SESSION_CHARGE_TYPES = new Set<string>(APPOINTMENT_QREDIT_CHARGE_TYPES)

/** Client no-shows are cancelled on the ENP side with this reason code. */
export const CLIENT_NO_SHOW_REASON_CODE = "client_unresponsive"

function sessionMinutes(input: WaiveReviewSummaryInput): number {
	const room = input.sessionRoom
	if (room?.endedAt) {
		return Math.max(0, Math.round((room.endedAt.getTime() - room.startedAt.getTime()) / 60_000))
	}
	const longest = Math.max(0, ...input.participants.map(p => p.durationSeconds ?? 0))
	return Math.round(longest / 60)
}

/**
 * One-line auto-review hint for a postpaid waive request. First matching rule wins.
 * Pure: callers load the appointment, room, and participant rows.
 */
export function buildWaiveReviewSummary(input: WaiveReviewSummaryInput): string {
	if (!SESSION_CHARGE_TYPES.has(input.entryType)) {
		return `Not a session charge (${input.chargeLabel.toLowerCase()})`
	}
	const appt = input.appointment
	const participantCount = new Set(input.participants.map(p => p.participantUserId)).size
	const sessionStarted = input.sessionRoom !== null && participantCount > 0
	const cancelled = appt?.status === "cancelled"

	if (cancelled && appt.cancelReasonCode === CLIENT_NO_SHOW_REASON_CODE) {
		return "Client no-show"
	}
	if (cancelled && appt.cancelledBy === "client" && !sessionStarted) {
		return "Cancelled by client before the session started"
	}
	if (appt?.status === "ended" && participantCount > 0) {
		const n = participantCount
		return `Session completed: ${n} ${n === 1 ? "participant" : "participants"}, ${sessionMinutes(input)} min`
	}
	if (cancelled && sessionStarted) {
		return `Cancelled mid-session after ${sessionMinutes(input)} min`
	}
	return "Review session details before deciding"
}
