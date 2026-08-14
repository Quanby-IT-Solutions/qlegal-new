import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"

describe("mapHypervergeStatusToDbStatus", () => {
	it.each([
		["manually_approved", "success"],
		["manually approved", "success"],
		["auto_approved", "success"],
		["approved", "success"],
		["needs_review", "needs_review"],
		["manual_review", "needs_review"],
		["manually_declined", "fail"],
		["manually declined", "fail"],
		["auto_declined", "fail"],
		["declined", "fail"],
	] as const)("maps %s to %s", (input, expected) => {
		expect(mapHypervergeStatusToDbStatus(input)).toBe(expected)
	})
})
