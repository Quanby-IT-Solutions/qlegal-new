import type { SessionSignerRole, SessionSignerSlot } from "@repo/contracts"

/** Map meeting signature roles onto session signer slot roles. */
export function sessionRoleFromMeetingSignerRole(
	role: "notary" | "principal" | "witness" | "enp"
): SessionSignerRole {
	if (role === "notary" || role === "enp") return "enp"
	return role
}

export function findSignerSlotScheduledAt(args: {
	slots: SessionSignerSlot[] | null | undefined
	role: "notary" | "principal" | "witness" | "enp"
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

export function formatSignerScheduleNotOpenMessage(scheduledAt: Date | string): string {
	const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt)
	const label = Number.isNaN(date.getTime())
		? String(scheduledAt)
		: date.toLocaleString("en-PH", {
				timeZone: "Asia/Manila",
				dateStyle: "medium",
				timeStyle: "short",
			})
	return `Available at ${label}`
}
