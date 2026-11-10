import {
	appointmentOccupiesSlot,
	bookedHoldFor,
	conflictingHold,
	createSlotClaimQueue,
	formatEnpSlotTakenMessage,
	holdsConflict,
	occupiedSpan,
	reviewHoldStarts,
	reviewOccupiesSlot,
	suggestAlternativeSlots,
	takeSlotIfFree,
} from "./enp-slot-occupancy"

const START = "2026-11-09T07:30:00.000Z" // 3:30 PM Asia/Manila

function hold(start: string, purpose: "notarization" | "consultation", durationMinutes: number) {
	const booked = bookedHoldFor({ start, purpose, durationMinutes })
	if (!booked) throw new Error("expected a hold")
	return booked
}

describe("ENP slot occupancy across REN and consultation", () => {
	it("rejects a consultation that starts at the same time as a REN", () => {
		const ren = hold(START, "notarization", 60)
		const consultation = hold(START, "consultation", 30)
		expect(holdsConflict(ren, consultation)).toBe(true)
		expect(conflictingHold(consultation, [ren])?.start).toBe(ren.start)
	})

	it("rejects a partial overlap when the REN is still in progress", () => {
		const ren = hold("2026-11-09T07:00:00.000Z", "notarization", 60)
		const consultation = hold(START, "consultation", 30)
		expect(holdsConflict(ren, consultation)).toBe(true)
	})

	it("allows back-to-back notarizations on a half-open interval", () => {
		const first = hold("2026-11-09T06:30:00.000Z", "notarization", 60)
		const next = hold(START, "notarization", 60)
		expect(first.inclusiveEnd).toBe(false)
		expect(holdsConflict(first, next)).toBe(false)
	})

	it("allows a booking that starts when a consultation hold ends", () => {
		const consultation = hold("2026-11-09T06:30:00.000Z", "consultation", 30)
		const nextRen = hold(START, "notarization", 30)
		const nextConsultation = hold(START, "consultation", 30)
		expect(consultation.holdMinutes).toBe(60)
		expect(consultation.inclusiveEnd).toBe(false)
		expect(holdsConflict(nextRen, consultation)).toBe(false)
		expect(holdsConflict(consultation, nextRen)).toBe(false)
		expect(holdsConflict(nextConsultation, consultation)).toBe(false)
	})

	it("releases a slot when the appointment is cancelled or declined", () => {
		expect(appointmentOccupiesSlot("cancelled")).toBe(false)
		expect(appointmentOccupiesSlot("declined")).toBe(false)
		for (const status of ["pending", "quote_sent", "confirmed", "in_session", "ended"]) {
			expect(appointmentOccupiesSlot(status)).toBe(true)
		}
		expect(reviewOccupiesSlot("pending")).toBe(true)
		expect(reviewOccupiesSlot("quote_sent")).toBe(true)
		expect(reviewOccupiesSlot("approved")).toBe(false)
		expect(reviewOccupiesSlot("cancelled")).toBe(false)

		const released = bookedHoldFor({
			start: START,
			purpose: "notarization",
			durationMinutes: 60,
		})
		const holds = appointmentOccupiesSlot("cancelled") && released ? [released] : []
		expect(conflictingHold(hold(START, "consultation", 30), holds)).toBeNull()
	})

	it("lengthens a notarization by paid extension blocks", () => {
		expect(
			occupiedSpan({ purpose: "notarization", durationMinutes: 60, extensionBlocks: 1 })
		).toEqual({ holdMinutes: 90, inclusiveEnd: false })
		expect(
			occupiedSpan({ purpose: "consultation", durationMinutes: 30, extensionBlocks: 1 })
		).toEqual({ holdMinutes: 90, inclusiveEnd: false })
	})

	it("holds quoted review times as well as the client's proposed slots", () => {
		expect(
			reviewHoldStarts({
				proposedSlots: ["2026-11-09T07:00:00.000Z"],
				quoteProposedSlots: [START],
				quoteScheduledAt: new Date("2026-11-09T08:00:00.000Z"),
			}).toSorted()
		).toEqual(
			[
				"2026-11-09T07:00:00.000Z",
				"2026-11-09T07:30:00.000Z",
				"2026-11-09T08:00:00.000Z",
			].toSorted()
		)
	})

	it("lets only one of two concurrent claims win the same slot", async () => {
		const holds: ReturnType<typeof hold>[] = []
		const claim = createSlotClaimQueue()
		const ren = hold(START, "notarization", 60)
		const consultation = hold(START, "consultation", 30)
		const [first, second] = await Promise.all([claim(holds, ren), claim(holds, consultation)])
		expect([first, second].filter(result => result === null)).toHaveLength(1)
		expect(holds).toHaveLength(1)
		expect(takeSlotIfFree(holds, consultation)).not.toBeNull()
	})

	it("names alternative open times when the requested slot is taken", () => {
		const candidate = hold(START, "consultation", 30)
		const alternatives = suggestAlternativeSlots({
			nowMs: Date.parse("2026-11-09T01:00:00.000Z"),
			timeZone: "Asia/Manila",
			candidate,
			holds: [hold(START, "notarization", 60)],
			availableByDate: null,
			limit: 3,
		})
		expect(alternatives).not.toContain(START)
		expect(alternatives.length).toBeGreaterThan(0)
		const message = formatEnpSlotTakenMessage(alternatives, "Asia/Manila")
		expect(message).toContain("no longer available")
		expect(message).toContain("Available times:")
	})
})
