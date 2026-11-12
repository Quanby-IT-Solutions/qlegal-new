import { describe, expect, it } from "vitest"

import { withSharedQuoteSchedule } from "./seed-quote-session-slots"

const CLIENT_REQUESTED_AT = "2026-11-11T01:11:00.000Z"

describe("withSharedQuoteSchedule", () => {
	it("prefills every document's slots with the client's requested time, not file createdAt", () => {
		const firstDocument = [
			{ role: "enp" as const, scheduledAt: "2026-11-11T01:11:00.000Z" },
			{ role: "principal" as const, scheduledAt: "2026-11-11T01:11:00.000Z" },
		]
		const laterDocument = [
			{ role: "enp" as const, scheduledAt: "2026-11-11T01:09:00.000Z" },
			{ role: "principal" as const, scheduledAt: "2026-11-11T01:09:00.000Z" },
		]

		const first = withSharedQuoteSchedule(firstDocument, CLIENT_REQUESTED_AT)
		const later = withSharedQuoteSchedule(laterDocument, CLIENT_REQUESTED_AT)

		expect(first.map(slot => slot.scheduledAt)).toEqual([
			CLIENT_REQUESTED_AT,
			CLIENT_REQUESTED_AT,
		])
		expect(later.map(slot => slot.scheduledAt)).toEqual([
			CLIENT_REQUESTED_AT,
			CLIENT_REQUESTED_AT,
		])
		expect(later.map(slot => slot.role)).toEqual(["enp", "principal"])
	})

	it("updates every role, not only the principal, so a shared schedule cannot collapse to an earlier createdAt", () => {
		const slots = [
			{ role: "enp" as const, scheduledAt: "2026-11-11T01:09:00.000Z" },
			{ role: "principal" as const, scheduledAt: "2026-11-11T01:09:00.000Z" },
			{ role: "witness" as const, scheduledAt: "2026-11-11T01:09:00.000Z" },
		]

		const next = withSharedQuoteSchedule(slots, CLIENT_REQUESTED_AT)

		expect(next).toEqual([
			{ role: "enp", scheduledAt: CLIENT_REQUESTED_AT },
			{ role: "principal", scheduledAt: CLIENT_REQUESTED_AT },
			{ role: "witness", scheduledAt: CLIENT_REQUESTED_AT },
		])
	})
})
