import { isIndependentEnpCalendarSyncCandidate } from "./google-calendar-queue"

describe("Google Calendar queue eligibility", () => {
	it("syncs connected ENPs with a personal workspace", () => {
		expect(
			isIndependentEnpCalendarSyncCandidate({
				subOrgKind: "personal",
				connectionStatus: "connected",
			})
		).toBe(true)

		expect(
			isIndependentEnpCalendarSyncCandidate({
				subOrgKind: "firm",
				connectionStatus: "connected",
			})
		).toBe(false)

		expect(
			isIndependentEnpCalendarSyncCandidate({
				subOrgKind: null,
				connectionStatus: null,
			})
		).toBe(false)
	})
})
