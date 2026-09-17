export type RenLiveRescheduleChild = {
	id: string
	status: string
	sessionSignerSlots: Array<{ role: string; scheduledAt: string }> | null
}

/**
 * Decide whether a REN reschedule touches a live meeting and which child rooms
 * must be closed. Rejects time changes on ended children.
 */
export function analyzeRenLiveReschedule(args: {
	parentStatus: string
	children: RenLiveRescheduleChild[]
	nextNonEnpSlots: Array<{ role: string; scheduledAt: string }>
}): { wasLive: boolean; liveChildIds: string[]; error: string | null } {
	const liveChildIds: string[] = []
	for (let i = 0; i < args.children.length; i++) {
		const child = args.children[i]!
		const slot = args.nextNonEnpSlots[i]
		if (!slot) continue
		const prevNonEnp = (child.sessionSignerSlots ?? []).find(s => s.role !== "enp")
		const timeChanged =
			!prevNonEnp ||
			new Date(prevNonEnp.scheduledAt).getTime() !== new Date(slot.scheduledAt).getTime()
		if (!timeChanged) continue
		if (child.status === "ended") {
			return {
				wasLive: false,
				liveChildIds: [],
				error: `Cannot reschedule ${slot.role === "witness" ? "Witness" : "Client"} — that signer meeting has already ended`,
			}
		}
		if (child.status === "in_session") {
			liveChildIds.push(child.id)
		}
	}
	return {
		wasLive: args.parentStatus === "in_session" || liveChildIds.length > 0,
		liveChildIds,
		error: null,
	}
}
