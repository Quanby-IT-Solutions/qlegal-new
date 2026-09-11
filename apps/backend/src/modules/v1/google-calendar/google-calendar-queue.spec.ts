import {
	isEnpCalendarSyncCandidate,
	mapClaimedGoogleCalendarJob,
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

	it("maps raw SQL job columns to the worker's camelCase fields", () => {
		expect(
			mapClaimedGoogleCalendarJob({
				id: 42,
				appointment_id: "appointment-1",
				operation: "upsert",
				idempotency_key: "upsert:appointment-1:1",
				status: "processing",
				attempts: 1,
				available_at: new Date("2026-09-11T00:00:00.000Z"),
				locked_at: new Date("2026-09-11T00:00:01.000Z"),
				last_error: null,
				completed_at: null,
				created_at: new Date("2026-09-11T00:00:00.000Z"),
				updated_at: new Date("2026-09-11T00:00:01.000Z"),
			})
		).toEqual(
			expect.objectContaining({
				id: 42,
				appointmentId: "appointment-1",
				operation: "upsert",
				idempotencyKey: "upsert:appointment-1:1",
				attempts: 1,
			})
		)
	})
})
