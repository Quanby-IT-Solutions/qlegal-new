import {
	changedSessionSignerSlotIndexes,
	formatIenScheduleLabel,
	meetingRoleFromSessionSlotRole,
	sessionSlotRoleOccurrenceIndex,
	sessionSlotRolesMatch,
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
