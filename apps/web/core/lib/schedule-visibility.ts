import { env } from "@/env"

/** Pre-recorded demo mode — see `NEXT_PUBLIC_HIDE_SCHEDULE_TIMES` in `env.ts`. */
export const HIDE_SCHEDULE_TIMES = env.NEXT_PUBLIC_HIDE_SCHEDULE_TIMES === "true"

/** Stamp every signer slot with the current time so the meeting/signing window is open immediately. */
export function scheduleSlotsNow<T extends { scheduledAt: string }>(
	slots: T[],
	now: Date = new Date()
): T[] {
	const iso = now.toISOString()
	return slots.map(slot => ({ ...slot, scheduledAt: iso }))
}
