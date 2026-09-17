import {
	isSplitRenSignerTopology,
	renRescheduleTopologyError,
	type RenSessionSignerSlot,
} from "./ren-reschedule-topology"

describe("renRescheduleTopologyError", () => {
	const t1 = "2026-09-11T08:00:00.000Z"
	const t2 = "2026-09-12T08:00:00.000Z"
	const t3 = "2026-09-13T08:00:00.000Z"

	const shared: RenSessionSignerSlot[] = [
		{ role: "enp", scheduledAt: t1 },
		{ role: "principal", scheduledAt: t1 },
		{ role: "witness", scheduledAt: t1 },
	]

	const split: RenSessionSignerSlot[] = [
		{ role: "enp", scheduledAt: t1 },
		{ role: "principal", scheduledAt: t1 },
		{ role: "witness", scheduledAt: t2 },
	]

	it("allows time-only edits on a split appointment", () => {
		const next: RenSessionSignerSlot[] = [
			{ role: "enp", scheduledAt: t1 },
			{ role: "principal", scheduledAt: t1 },
			{ role: "witness", scheduledAt: t3 },
		]
		expect(renRescheduleTopologyError({ nextSlots: next, childCount: 2 })).toBeNull()
	})

	it("allows identical times on a split appointment without collapsing children", () => {
		expect(renRescheduleTopologyError({ nextSlots: shared, childCount: 2 })).toBeNull()
	})

	it("allows separating times on a split appointment that currently shares one clock time", () => {
		expect(renRescheduleTopologyError({ nextSlots: split, childCount: 2 })).toBeNull()
	})

	it("rejects splitting a shared session that has no children", () => {
		expect(renRescheduleTopologyError({ nextSlots: split, childCount: 0 })).toMatch(
			/separate signer meetings/i
		)
	})

	it("allows time-only edits on a shared one-room session", () => {
		const next: RenSessionSignerSlot[] = [
			{ role: "enp", scheduledAt: t2 },
			{ role: "principal", scheduledAt: t2 },
			{ role: "witness", scheduledAt: t2 },
		]
		expect(renRescheduleTopologyError({ nextSlots: next, childCount: 0 })).toBeNull()
	})

	it("rejects changing child count", () => {
		const next: RenSessionSignerSlot[] = [
			{ role: "enp", scheduledAt: t1 },
			{ role: "principal", scheduledAt: t1 },
			{ role: "witness", scheduledAt: t2 },
			{ role: "witness", scheduledAt: t3 },
		]
		expect(renRescheduleTopologyError({ nextSlots: next, childCount: 2 })).toMatch(/add or remove/i)
	})

	it("detects time-based split from non-ENP times only", () => {
		expect(isSplitRenSignerTopology(split)).toBe(true)
		expect(isSplitRenSignerTopology(shared)).toBe(false)
	})
})
