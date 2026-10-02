import type { PendingEnpReview } from "@repo/contracts"

import { RATE_ENP_AFTER_SESSION_STORAGE_KEY } from "@/features/appointments/lib/meeting-access"

const DISMISSED_STORAGE_KEY = "qlegal-enp-review-dismissed"

/**
 * The just-finished appointment wins when it is still pending; otherwise the most recent pending
 * review the client has not dismissed this browser session. `items` is newest first.
 */
export function selectAutoPromptReview(
	items: readonly PendingEnpReview[],
	preferredAppointmentId: string | null,
	dismissedAppointmentIds: ReadonlySet<string>
): PendingEnpReview | null {
	if (preferredAppointmentId) {
		const preferred = items.find(item => item.appointmentId === preferredAppointmentId)
		if (preferred) return preferred
	}
	return items.find(item => !dismissedAppointmentIds.has(item.appointmentId)) ?? null
}

/** Reads and clears the “just finished” appointment id. */
export function takeEndedSessionForRating(): string | null {
	try {
		const id = sessionStorage.getItem(RATE_ENP_AFTER_SESSION_STORAGE_KEY)
		if (id) sessionStorage.removeItem(RATE_ENP_AFTER_SESSION_STORAGE_KEY)
		return id?.trim() || null
	} catch {
		return null
	}
}

export function readDismissedReviewPrompts(): Set<string> {
	try {
		const raw = sessionStorage.getItem(DISMISSED_STORAGE_KEY)
		const parsed: unknown = raw ? JSON.parse(raw) : []
		return new Set(Array.isArray(parsed) ? parsed.filter(v => typeof v === "string") : [])
	} catch {
		return new Set()
	}
}

export function dismissReviewPrompt(appointmentId: string): void {
	try {
		const next = readDismissedReviewPrompts()
		next.add(appointmentId)
		sessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...next]))
	} catch {
		/* ignore quota / private mode */
	}
}
