export type SessionSignerRole = "enp" | "principal" | "witness"

export type SessionSignerSlot = {
	role: SessionSignerRole
	scheduledAt: string
}

export type MeetingSignerRole = "notary" | "principal" | "witness"

function normalizeSignerScheduleMinuteKey(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso.trim()
	return date.toISOString().slice(0, 16)
}

export function meetingRoleFromSessionSlotRole(role: SessionSignerRole): MeetingSignerRole {
	return role === "enp" ? "notary" : role
}

export function sessionSlotRolesMatch(
	current: SessionSignerSlot[],
	next: SessionSignerSlot[]
): boolean {
	if (current.length !== next.length) return false
	return current.every((slot, index) => slot.role === next[index]?.role)
}

export function changedSessionSignerSlotIndexes(
	current: SessionSignerSlot[],
	next: SessionSignerSlot[]
): number[] {
	const changed: number[] = []
	const len = Math.min(current.length, next.length)
	for (let index = 0; index < len; index++) {
		const before = current[index]?.scheduledAt?.trim() ?? ""
		const after = next[index]?.scheduledAt?.trim() ?? ""
		if (!before || !after) {
			if (before !== after) changed.push(index)
			continue
		}
		if (normalizeSignerScheduleMinuteKey(before) !== normalizeSignerScheduleMinuteKey(after)) {
			changed.push(index)
		}
	}
	return changed
}

/** Occurrence index among slots that share the same role (0-based). */
export function sessionSlotRoleOccurrenceIndex(
	slots: SessionSignerSlot[],
	slotIndex: number
): number {
	const target = slots[slotIndex]?.role
	if (!target) return 0
	let occurrence = 0
	for (let i = 0; i < slotIndex; i++) {
		if (slots[i]?.role === target) occurrence++
	}
	return occurrence
}

export function formatIenScheduleLabel(
	scheduledAt: Date | string | null | undefined
): string | null {
	if (scheduledAt == null) return null
	const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short",
	})
}
