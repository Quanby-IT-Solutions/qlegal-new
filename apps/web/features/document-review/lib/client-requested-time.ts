import { formatConsultationSchedule } from "./consultation-schedule"

/** Label for the client's preferred notarization time. */
export const CLIENT_REQUESTED_TIME_LABEL = "Client requested:"

/**
 * Manila wall-clock label for a stored `proposedSlots` ISO.
 * The review Contact details card should use this same formatter.
 */
export function formatClientRequestedTime(iso: string): string {
	return formatConsultationSchedule(iso)
}

/** Send-quote helper copy when the schedule was seeded from the client's request. */
export function clientRequestedScheduleSentence(iso: string): string {
	return `Client requested ${formatClientRequestedTime(iso)}. Keep it or propose another time (Philippine time).`
}
