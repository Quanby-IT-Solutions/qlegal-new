import {
	isEnpCalendarSyncCandidate,
	shouldSyncAppointmentCalendarEvent,
} from "./google-calendar-queue"

describe("Google Calendar queue eligibility", () => {
	it("syncs connected ENPs with personal or firm workspaces", () => {
		expect(
			isEnpCalendarSyncCandidate({
				subOrgKind: "personal",
				connectionStatus: "connected",
			})
		).toBe(true)

		expect(
			isEnpCalendarSyncCandidate({
				subOrgKind: "firm",
				connectionStatus: "connected",
			})
		).toBe(true)

		expect(
			isEnpCalendarSyncCandidate({
				subOrgKind: null,
				connectionStatus: null,
			})
		).toBe(false)
	})

	it("does not create a calendar event for a split REN parent shell", () => {
		expect(shouldSyncAppointmentCalendarEvent({ hasChildMeetings: true })).toBe(false)
		expect(shouldSyncAppointmentCalendarEvent({ hasChildMeetings: false })).toBe(true)
	})
})
