import { buildGoogleCalendarEvent, googleCalendarEventId } from "./google-calendar-event"

describe("google calendar event mapping", () => {
	it("maps a confirmed appointment to a privacy-safe timed event", () => {
		const event = buildGoogleCalendarEvent({
			appointmentId: "appointment-123",
			appointmentPurpose: "notarization",
			sessionMode: "remote",
			title: "Client consultation",
			description: "Private legal details must not be copied to Google Calendar.",
			scheduledAt: new Date("2026-09-12T03:00:00.000Z"),
			durationMinutes: 60,
			location: "Makati office",
			meetingUrl: "https://meet.example.test/appointment-123",
			appointmentUrl: "https://qlegal.example.com/appointments/appointment-123",
			calendarTimeZone: "Asia/Manila",
			clientEmail: "client@example.com",
			enpEmail: "lawyer@example.com",
		})

		expect(event.summary).toBe("NotarioPH REN Appointment")
		expect(event.description).toContain("appointment-123")
		expect(event.description).toContain("https://qlegal.example.com/appointments/appointment-123")
		expect(event.description).not.toContain("Private legal details")
		expect(event.location).toBe("Makati office")
		expect(event.start.timeZone).toBe("Asia/Manila")
		expect(event.end.timeZone).toBe("Asia/Manila")
		expect(event.attendees).toEqual([
			{ email: "client@example.com" },
			{ email: "lawyer@example.com" },
		])
		expect(event.extendedProperties?.private?.qlegalAppointmentId).toBe("appointment-123")
	})

	it("derives a stable Google event id from the appointment id", () => {
		expect(googleCalendarEventId("appointment-123")).toBe(googleCalendarEventId("appointment-123"))
		expect(googleCalendarEventId("appointment-123")).toMatch(/^[a-v0-9]+$/)
	})
})
