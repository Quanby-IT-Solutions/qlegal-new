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
	if (scheduledAt === null || scheduledAt === undefined) return null
	const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt)
	if (Number.isNaN(date.getTime())) return null
	return date.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short",
	})
}

export type MeetingSignatureSignedCheckRow = {
	signerRole: string
	status: string
	documentFileObjectId: string
	signingOrder: number
}

function msrRowsByRole(
	msrRows: ReadonlyArray<MeetingSignatureSignedCheckRow>
): Map<string, MeetingSignatureSignedCheckRow[]> {
	const msrByRole = new Map<string, MeetingSignatureSignedCheckRow[]>()
	for (const msr of msrRows) {
		const bucket = msrByRole.get(msr.signerRole) ?? []
		bucket.push(msr)
		msrByRole.set(msr.signerRole, bucket)
	}
	return msrByRole
}

/** True when the Nth occurrence of this session slot role has a signed MSR on any document. */
export function sessionSignerSlotHasSignedMsr(
	slots: SessionSignerSlot[],
	slotIndex: number,
	msrRows: ReadonlyArray<MeetingSignatureSignedCheckRow>
): boolean {
	const slot = slots[slotIndex]
	if (!slot) return false
	const meetingRole = meetingRoleFromSessionSlotRole(slot.role)
	const occurrence = sessionSlotRoleOccurrenceIndex(slots, slotIndex)
	const roleRows = msrRowsByRole(msrRows).get(meetingRole) ?? []
	const docs = [...new Set(roleRows.map(row => row.documentFileObjectId))]
	for (const documentFileObjectId of docs) {
		const forDoc = roleRows
			.filter(row => row.documentFileObjectId === documentFileObjectId)
			.toSorted((a, b) => a.signingOrder - b.signingOrder)
		if (forDoc[occurrence]?.status === "signed") return true
	}
	return false
}

/**
 * Reject schedule changes for signers who already signed (IEN + REN).
 * Returns an error message, or null when all changed slots are still pending.
 */
export function rescheduleSignedSignerSlotError(args: {
	nextSlots: SessionSignerSlot[]
	changedIndexes: number[]
	msrRows: ReadonlyArray<MeetingSignatureSignedCheckRow>
}): string | null {
	for (const slotIndex of args.changedIndexes) {
		const slot = args.nextSlots[slotIndex]
		if (!slot) continue
		if (sessionSignerSlotHasSignedMsr(args.nextSlots, slotIndex, args.msrRows)) {
			return `Cannot reschedule ${slot.role} — that signer has already signed`
		}
	}
	return null
}

/** Parallel to sessionSignerSlots: true when that slot’s matching MSR is already signed. */
export function sessionSignerSlotsSignedFlags(
	slots: SessionSignerSlot[],
	msrRows: ReadonlyArray<MeetingSignatureSignedCheckRow>
): boolean[] {
	return slots.map((_, index) => sessionSignerSlotHasSignedMsr(slots, index, msrRows))
}

/**
 * Earliest schedule among signers who still need to sign.
 * Mid-session REN/IEN reschedule must not pin `appointments.scheduled_at` (and Start REN)
 * to already-signed slots that kept their old time.
 */
export function earliestOpenSessionSignerScheduledAt(
	slots: SessionSignerSlot[],
	msrRows: ReadonlyArray<MeetingSignatureSignedCheckRow>
): string | null {
	if (slots.length === 0) return null
	const openIndexes = slots
		.map((_, index) => index)
		.filter(index => !sessionSignerSlotHasSignedMsr(slots, index, msrRows))
	const openNonEnp = openIndexes.filter(index => slots[index]?.role !== "enp")
	const candidateIndexes =
		openNonEnp.length > 0
			? openNonEnp
			: openIndexes.length > 0
				? openIndexes
				: slots.map((_, index) => index)

	let earliest = slots[candidateIndexes[0]!]!
	for (const index of candidateIndexes) {
		const slot = slots[index]!
		if (new Date(slot.scheduledAt).getTime() < new Date(earliest.scheduledAt).getTime()) {
			earliest = slot
		}
	}
	return earliest.scheduledAt
}
