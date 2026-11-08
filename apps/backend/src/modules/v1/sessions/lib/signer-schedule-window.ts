import type { SessionSignerRole, SessionSignerSlot } from "@repo/contracts"

/**
 * Map meeting and signing-party roles onto session signer slot roles.
 * An added client is a principal. An added ENP shares the notary seat.
 */
export function sessionRoleFromMeetingSignerRole(role: string): SessionSignerRole {
	const value = role.trim().toLowerCase()
	if (value === "notary" || value === "enp") return "enp"
	if (value === "witness") return "witness"
	return "principal"
}

export function findSignerSlotScheduledAt(args: {
	slots: SessionSignerSlot[] | null | undefined
	role: string
	/** Prefer the Nth matching role when multiple principals/witnesses exist. */
	occurrenceIndex?: number
}): string | null {
	const target = sessionRoleFromMeetingSignerRole(args.role)
	const matches = (args.slots ?? []).filter(slot => slot.role === target)
	if (!matches.length) return null
	const index = Math.max(0, args.occurrenceIndex ?? 0)
	return matches[Math.min(index, matches.length - 1)]?.scheduledAt ?? null
}

/** Earliest moment the signer may open their link / receive an invite (scheduledAt − lead). */
export function signerScheduleWindowOpensAt(
	scheduledAt: Date | string | null | undefined,
	leadMinutes: number
): Date | null {
	if (scheduledAt === null || scheduledAt === undefined) return null
	const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt)
	if (Number.isNaN(date.getTime())) return null
	return new Date(date.getTime() - Math.max(0, leadMinutes) * 60_000)
}

export function isSignerScheduleWindowOpen(args: {
	scheduledAt: Date | string | null | undefined
	now?: Date
	leadMinutes: number
}): boolean {
	const opensAt = signerScheduleWindowOpensAt(args.scheduledAt, args.leadMinutes)
	if (!opensAt) return true
	const now = args.now ?? new Date()
	return now.getTime() >= opensAt.getTime()
}

/** End of the LiveKit join window: scheduledAt + appointment duration. */
export function signerScheduleWindowEndsAt(
	scheduledAt: Date | string | null | undefined,
	durationMinutes: number
): Date | null {
	if (scheduledAt === null || scheduledAt === undefined) return null
	const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt)
	if (Number.isNaN(date.getTime())) return null
	return new Date(date.getTime() + Math.max(0, durationMinutes) * 60_000)
}

export type SignerLiveKitAdmissionWindowState = "open" | "before" | "ended" | "unscheduled"

/**
 * Queued LiveKit admission: lead before scheduledAt through scheduledAt + duration.
 * Missing schedule is treated as always open (same as invite/sign soft gates).
 */
export function getSignerLiveKitAdmissionWindowState(args: {
	scheduledAt: Date | string | null | undefined
	durationMinutes: number
	leadMinutes: number
	now?: Date
}): SignerLiveKitAdmissionWindowState {
	const opensAt = signerScheduleWindowOpensAt(args.scheduledAt, args.leadMinutes)
	const endsAt = signerScheduleWindowEndsAt(args.scheduledAt, args.durationMinutes)
	if (!opensAt || !endsAt) return "unscheduled"
	const now = args.now ?? new Date()
	if (now.getTime() < opensAt.getTime()) return "before"
	if (now.getTime() >= endsAt.getTime()) return "ended"
	return "open"
}

function formatPhScheduleLabel(value: Date | string): string {
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return String(value)
	return date.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short",
	})
}

export function formatSignerScheduleNotOpenMessage(
	scheduledAt: Date | string,
	opts?: { suggestReschedule?: boolean }
): string {
	const available = `Available at ${formatPhScheduleLabel(scheduledAt)}`
	if (!opts?.suggestReschedule) return available
	return `${available}. Reschedule the signing time to continue in this live session.`
}

export function formatSignerScheduleWindowEndedMessage(
	scheduledAt: Date | string,
	durationMinutes: number
): string {
	const endsAt = signerScheduleWindowEndsAt(scheduledAt, durationMinutes)
	const label = endsAt ? formatPhScheduleLabel(endsAt) : formatPhScheduleLabel(scheduledAt)
	return `Your scheduled joining window ended at ${label}.`
}
