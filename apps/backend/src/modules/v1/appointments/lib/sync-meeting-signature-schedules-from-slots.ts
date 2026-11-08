import {
	meetingRoleFromSessionSlotRole,
	sessionSlotRoleOccurrenceIndex,
	type SessionSignerSlot,
} from "./reschedule-ien-signer-slots"

export type MeetingSignatureScheduleRow = {
	id: string
	signerRole: string
	status: string
	documentFileObjectId: string
	signingOrder: number
}

/**
 * Keep pending meeting_signature_requests.scheduledAt aligned with sessionSignerSlots
 * after a reschedule. IEN already did this; REN live signing uses the same column and
 * must not keep the quote-time window after the ENP moves the meeting.
 */
export function meetingSignatureScheduleUpdatesFromSlots(args: {
	nextSlots: SessionSignerSlot[]
	changedIndexes: number[]
	msrRows: MeetingSignatureScheduleRow[]
}): Array<{ id: string; scheduledAt: Date }> {
	const msrByRole = new Map<string, MeetingSignatureScheduleRow[]>()
	for (const msr of args.msrRows) {
		const bucket = msrByRole.get(msr.signerRole) ?? []
		bucket.push(msr)
		msrByRole.set(msr.signerRole, bucket)
	}

	const updates: Array<{ id: string; scheduledAt: Date }> = []
	const seen = new Set<string>()

	for (const slotIndex of args.changedIndexes) {
		const slot = args.nextSlots[slotIndex]
		if (!slot) continue
		const meetingRole = meetingRoleFromSessionSlotRole(slot.role)
		const occurrence = sessionSlotRoleOccurrenceIndex(args.nextSlots, slotIndex)
		const scheduledAt = new Date(slot.scheduledAt)
		if (Number.isNaN(scheduledAt.getTime())) continue

		const roleRows = msrByRole.get(meetingRole) ?? []
		const docs = [...new Set(roleRows.map(row => row.documentFileObjectId))]
		for (const documentFileObjectId of docs) {
			const forDoc = roleRows
				.filter(row => row.documentFileObjectId === documentFileObjectId)
				.toSorted((a, b) => a.signingOrder - b.signingOrder)
			const match = forDoc[occurrence]
			if (!match || match.status === "signed") continue
			if (seen.has(match.id)) continue
			seen.add(match.id)
			updates.push({ id: match.id, scheduledAt })
		}
	}

	return updates
}
