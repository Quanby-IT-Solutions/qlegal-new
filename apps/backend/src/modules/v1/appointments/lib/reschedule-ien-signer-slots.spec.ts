import {
	changedSessionSignerSlotIndexes,
	earliestOpenSessionSignerScheduledAt,
	formatIenScheduleLabel,
	meetingRoleFromSessionSlotRole,
	rescheduleSignedSignerSlotError,
	sessionSlotRoleOccurrenceIndex,
	sessionSlotRolesMatch,
	sessionSignerSlotsSignedFlags,
	type MeetingSignatureSignedCheckRow,
	type SessionSignerSlot,
} from "./reschedule-ien-signer-slots"

describe("reschedule-ien-signer-slots helpers", () => {
	const base: SessionSignerSlot[] = [
		{ role: "enp", scheduledAt: "2026-09-10T02:00:00.000Z" },
		{ role: "principal", scheduledAt: "2026-09-10T03:00:00.000Z" },
		{ role: "witness", scheduledAt: "2026-09-10T04:00:00.000Z" },
	]

	it("maps session roles onto meeting signature roles", () => {
		expect(meetingRoleFromSessionSlotRole("enp")).toBe("notary")
		expect(meetingRoleFromSessionSlotRole("principal")).toBe("principal")
		expect(meetingRoleFromSessionSlotRole("witness")).toBe("witness")
	})

	it("detects role mismatches", () => {
		expect(sessionSlotRolesMatch(base, base)).toBe(true)
		expect(
			sessionSlotRolesMatch(base, [
				{ role: "enp", scheduledAt: base[0]!.scheduledAt },
				{ role: "witness", scheduledAt: base[1]!.scheduledAt },
				{ role: "principal", scheduledAt: base[2]!.scheduledAt },
			])
		).toBe(false)
	})

	it("finds changed schedule indexes by minute", () => {
		const next = base.map(slot => ({ ...slot }))
		next[1] = { ...next[1]!, scheduledAt: "2026-09-10T05:30:00.000Z" }
		expect(changedSessionSignerSlotIndexes(base, next)).toEqual([1])
	})

	it("computes role occurrence indexes", () => {
		const slots: SessionSignerSlot[] = [
			{ role: "enp", scheduledAt: "2026-09-10T02:00:00.000Z" },
			{ role: "principal", scheduledAt: "2026-09-10T03:00:00.000Z" },
			{ role: "principal", scheduledAt: "2026-09-10T04:00:00.000Z" },
			{ role: "witness", scheduledAt: "2026-09-10T05:00:00.000Z" },
		]
		expect(sessionSlotRoleOccurrenceIndex(slots, 1)).toBe(0)
		expect(sessionSlotRoleOccurrenceIndex(slots, 2)).toBe(1)
		expect(sessionSlotRoleOccurrenceIndex(slots, 3)).toBe(0)
	})

	it("formats schedule labels in Asia/Manila (not server UTC)", () => {
		// 00:50 UTC = 08:50 AM PHT
		expect(formatIenScheduleLabel("2026-09-18T00:50:00.000Z")).toMatch(/8:50\s*AM/i)
		expect(formatIenScheduleLabel(null)).toBeNull()
	})
})

describe("rescheduleSignedSignerSlotError / sessionSignerSlotsSignedFlags", () => {
	const slots: SessionSignerSlot[] = [
		{ role: "enp", scheduledAt: "2026-09-10T02:00:00.000Z" },
		{ role: "principal", scheduledAt: "2026-09-10T03:00:00.000Z" },
		{ role: "principal", scheduledAt: "2026-09-10T04:00:00.000Z" },
		{ role: "witness", scheduledAt: "2026-09-10T05:00:00.000Z" },
	]

	const pendingPrincipal: MeetingSignatureSignedCheckRow = {
		signerRole: "principal",
		status: "pending",
		documentFileObjectId: "doc-1",
		signingOrder: 1,
	}
	const signedPrincipal: MeetingSignatureSignedCheckRow = {
		...pendingPrincipal,
		status: "signed",
	}
	const pendingPrincipal2: MeetingSignatureSignedCheckRow = {
		signerRole: "principal",
		status: "pending",
		documentFileObjectId: "doc-1",
		signingOrder: 2,
	}
	const pendingWitness: MeetingSignatureSignedCheckRow = {
		signerRole: "witness",
		status: "pending",
		documentFileObjectId: "doc-1",
		signingOrder: 3,
	}

	it("allows changing unsigned signer schedules", () => {
		expect(
			rescheduleSignedSignerSlotError({
				nextSlots: slots,
				changedIndexes: [1, 3],
				msrRows: [pendingPrincipal, pendingPrincipal2, pendingWitness],
			})
		).toBeNull()
	})

	it("blocks changing a signed principal schedule", () => {
		expect(
			rescheduleSignedSignerSlotError({
				nextSlots: slots,
				changedIndexes: [1],
				msrRows: [signedPrincipal, pendingPrincipal2, pendingWitness],
			})
		).toBe("Cannot reschedule principal — that signer has already signed")
	})

	it("matches the Nth principal occurrence when blocking signed slots", () => {
		expect(
			rescheduleSignedSignerSlotError({
				nextSlots: slots,
				changedIndexes: [2],
				msrRows: [
					signedPrincipal,
					{ ...pendingPrincipal2, status: "signed" },
					pendingWitness,
				],
			})
		).toBe("Cannot reschedule principal — that signer has already signed")

		expect(
			rescheduleSignedSignerSlotError({
				nextSlots: slots,
				changedIndexes: [2],
				msrRows: [signedPrincipal, pendingPrincipal2, pendingWitness],
			})
		).toBeNull()
	})

	it("ignores signed MSRs when that slot’s time did not change", () => {
		expect(
			rescheduleSignedSignerSlotError({
				nextSlots: slots,
				changedIndexes: [3],
				msrRows: [signedPrincipal, pendingPrincipal2, pendingWitness],
			})
		).toBeNull()
	})

	it("builds per-slot signed flags parallel to sessionSignerSlots", () => {
		expect(
			sessionSignerSlotsSignedFlags(slots, [
				signedPrincipal,
				pendingPrincipal2,
				pendingWitness,
			])
		).toEqual([false, true, false, false])
	})

	it("uses earliest unsigned non-ENP schedule after partial signing", () => {
		const midSession: SessionSignerSlot[] = [
			{ role: "enp", scheduledAt: "2026-11-18T11:56:44.287Z" },
			{ role: "principal", scheduledAt: "2026-11-18T10:50:16.232Z" },
			{ role: "principal", scheduledAt: "2026-11-18T10:50:16.232Z" },
			{ role: "principal", scheduledAt: "2026-11-18T11:56:44.287Z" },
		]
		expect(
			earliestOpenSessionSignerScheduledAt(midSession, [
				{ ...signedPrincipal, signingOrder: 1 },
				{ ...signedPrincipal, signingOrder: 2 },
				{ ...pendingPrincipal2, signingOrder: 3 },
			])
		).toBe("2026-11-18T11:56:44.287Z")
	})
})
