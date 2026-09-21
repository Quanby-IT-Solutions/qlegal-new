export type RenSessionSignerSlot = {
	role: "enp" | "principal" | "witness"
	scheduledAt: string
}

function nonEnpSlots(slots: RenSessionSignerSlot[]): RenSessionSignerSlot[] {
	return slots.filter(slot => slot.role !== "enp")
}

function schedulesShared(slots: RenSessionSignerSlot[]): boolean {
	if (slots.length <= 1) return true
	const first = new Date(slots[0]!.scheduledAt).getTime()
	return slots.every(slot => new Date(slot.scheduledAt).getTime() === first)
}

/** True when non-ENP schedules differ (one child meeting per non-ENP signer). */
export function isSplitRenSignerTopology(slots: RenSessionSignerSlot[]): boolean {
	const nonEnp = nonEnpSlots(slots)
	if (!nonEnp.length) return false
	return !schedulesShared(nonEnp)
}

/**
 * v1 REN reschedule keeps child topology stable (shared = no children, split = has children).
 * Non-ENP wall-clock times may match or differ; matching times do not create or collapse children.
 */
export function renRescheduleTopologyError(args: {
	nextSlots: RenSessionSignerSlot[]
	childCount: number
}): string | null {
	const nextNonEnp = nonEnpSlots(args.nextSlots)
	const nextTimesDiffer = isSplitRenSignerTopology(args.nextSlots)

	if (args.childCount > 0) {
		if (nextNonEnp.length !== args.childCount) {
			return "Cannot add or remove signer meetings when rescheduling — only scheduled times"
		}
		return null
	}

	// Shared session (no children): different non-ENP times would imply creating child meetings.
	if (nextTimesDiffer) {
		return "Cannot split into separate signer meetings when rescheduling — only scheduled times"
	}

	return null
}
