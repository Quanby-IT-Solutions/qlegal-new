import { beforeEach, describe, expect, it } from "vitest"

import { resetRealtimeEventGuard, shouldApplyRealtimeEvent } from "./realtime-event-guard"

describe("shouldApplyRealtimeEvent", () => {
	beforeEach(() => {
		resetRealtimeEventGuard()
	})

	it("applies an unstamped event every time (older backend)", () => {
		expect(shouldApplyRealtimeEvent("r:1", {})).toBe(true)
		expect(shouldApplyRealtimeEvent("r:1", {})).toBe(true)
	})

	it("applies the same eventId only once", () => {
		const event = { eventId: "evt-1", emittedAtMs: 1_000 }
		expect(shouldApplyRealtimeEvent("r:1", event)).toBe(true)
		expect(shouldApplyRealtimeEvent("r:1", event)).toBe(false)
	})

	it("drops an event older than one already applied for the same resource", () => {
		expect(shouldApplyRealtimeEvent("r:1", { eventId: "evt-2", emittedAtMs: 2_000 })).toBe(true)
		expect(shouldApplyRealtimeEvent("r:1", { eventId: "evt-1", emittedAtMs: 1_000 })).toBe(false)
	})

	it("tracks versions per resource key", () => {
		expect(shouldApplyRealtimeEvent("r:1", { eventId: "evt-a", emittedAtMs: 2_000 })).toBe(true)
		expect(shouldApplyRealtimeEvent("r:2", { eventId: "evt-b", emittedAtMs: 1_000 })).toBe(true)
	})

	it("applies equal-version events with fresh ids (two emits in the same millisecond)", () => {
		expect(shouldApplyRealtimeEvent("r:1", { eventId: "evt-a", emittedAtMs: 1_000 })).toBe(true)
		expect(shouldApplyRealtimeEvent("r:1", { eventId: "evt-b", emittedAtMs: 1_000 })).toBe(true)
	})
})
