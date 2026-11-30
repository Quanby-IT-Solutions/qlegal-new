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
	/** Present when reordering pending signers after a schedule sync. */
	scheduledAt?: Date | string | null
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

function scheduleTimeMs(value: Date | string | null | undefined): number {
	if (value === null || value === undefined) return Number.POSITIVE_INFINITY
	const time = value instanceof Date ? value.getTime() : Date.parse(String(value))
	return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY
}

/**
 * After REN reschedule syncs `scheduledAt`, reorder pending non-notary signers so the
 * earliest schedule signs first. Signed rows keep relative order at the front; notary last.
 * No-op when a document has fewer than 2 pending non-notary rows.
 */
export function meetingSignatureOrderUpdatesFromSchedules(args: {
	msrRows: MeetingSignatureScheduleRow[]
}): Array<{ id: string; signingOrder: number }> {
	const byDoc = new Map<string, MeetingSignatureScheduleRow[]>()
	for (const row of args.msrRows) {
		const bucket = byDoc.get(row.documentFileObjectId) ?? []
		bucket.push(row)
		byDoc.set(row.documentFileObjectId, bucket)
	}

	const updates: Array<{ id: string; signingOrder: number }> = []

	for (const rows of byDoc.values()) {
		const sorted = [...rows].sort((a, b) => a.signingOrder - b.signingOrder)
		const signedNonNotary = sorted.filter(r => r.status === "signed" && r.signerRole !== "notary")
		const pendingNonNotary = sorted.filter(r => r.status !== "signed" && r.signerRole !== "notary")
		const notaries = sorted.filter(r => r.signerRole === "notary")

		if (pendingNonNotary.length < 2) continue

		const pendingOrdered = [...pendingNonNotary].sort((a, b) => {
			const timeDiff = scheduleTimeMs(a.scheduledAt) - scheduleTimeMs(b.scheduledAt)
			if (timeDiff !== 0) return timeDiff
			return a.signingOrder - b.signingOrder
		})

		const ordered = [...signedNonNotary, ...pendingOrdered, ...notaries]
		ordered.forEach((row, index) => {
			const signingOrder = index + 1
			if (row.signingOrder !== signingOrder) {
				updates.push({ id: row.id, signingOrder })
			}
		})
	}

	return updates
}

/** Apply schedule updates onto an in-memory MSR list before recomputing signing order. */
export function withMergedMeetingSignatureSchedules(
	msrRows: MeetingSignatureScheduleRow[],
	scheduleUpdates: Array<{ id: string; scheduledAt: Date }>
): MeetingSignatureScheduleRow[] {
	if (scheduleUpdates.length === 0) return msrRows
	const byId = new Map(scheduleUpdates.map(u => [u.id, u.scheduledAt] as const))
	return msrRows.map(row => {
		const next = byId.get(row.id)
		return next ? { ...row, scheduledAt: next } : row
	})
}
