import { appointmentIcsAttachment, appointmentIcsUid, buildAppointmentIcs } from "./appointment-ics"

const BASE = {
	appointmentId: "appt-123",
	title: "Notarization session",
	scheduledAt: new Date("2026-10-20T06:30:00.000Z"),
	durationMinutes: 45,
	uidDomain: "quanbyit.com",
	now: new Date("2026-10-12T01:02:03.000Z"),
}

function lines(ics: string): string[] {
	return ics.split("\r\n")
}

describe("appointment .ics payload", () => {
	it("emits a complete VEVENT with UTC timestamps", () => {
		const ics = buildAppointmentIcs(BASE)

		expect(lines(ics)).toEqual([
			"BEGIN:VCALENDAR",
			"VERSION:2.0",
			"PRODID:-//Quanby Legal//QLegal//EN",
			"CALSCALE:GREGORIAN",
			"METHOD:PUBLISH",
			"BEGIN:VEVENT",
			"UID:qlegal-appointment-appt-123@quanbyit.com",
			"DTSTAMP:20261012T010203Z",
			"DTSTART:20261020T063000Z",
			"DTEND:20261020T071500Z",
			"SUMMARY:Notarization session",
			"STATUS:CONFIRMED",
			"SEQUENCE:0",
			"TRANSP:OPAQUE",
			"END:VEVENT",
			"END:VCALENDAR",
			"",
		])
	})

	it("uses CRLF line endings and a trailing break, per RFC 5545 3.1", () => {
		const ics = buildAppointmentIcs(BASE)

		expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true)
		// No bare LF anywhere: a lone \n breaks strict parsers (notably older Outlook).
		expect(/[^\r]\n/.test(ics)).toBe(false)
	})

	it("derives DTEND from the duration and never produces a zero-length event", () => {
		const zero = buildAppointmentIcs({ ...BASE, durationMinutes: 0 })

		expect(zero).toContain("DTSTART:20261020T063000Z")
		expect(zero).toContain("DTEND:20261020T063100Z")
	})

	it("escapes the characters RFC 5545 reserves", () => {
		const ics = buildAppointmentIcs({
			...BASE,
			title: "Deed; sale, lease \\ transfer",
			location: "Unit 5, Tower A; Makati",
		})

		// String.raw so the expected escaping is literal: a JS "\\;" collapses to ";" and would
		// assert the opposite of what RFC 5545 requires.
		expect(ics).toContain(String.raw`SUMMARY:Deed\; sale\, lease \\ transfer`)
		expect(ics).toContain(String.raw`LOCATION:Unit 5\, Tower A\; Makati`)
	})

	it("flattens newlines in the description into escaped \\n", () => {
		const ics = buildAppointmentIcs({
			...BASE,
			description: "First line\nSecond line",
			enpName: "Atty. Reyes",
		})

		const description = lines(ics).find(l => l.startsWith("DESCRIPTION:"))
		expect(description).toBe("DESCRIPTION:First line\\nSecond line\\nNotary public: Atty. Reyes")
	})

	it("prefers an explicit location but falls back to the meeting URL", () => {
		expect(buildAppointmentIcs({ ...BASE, meetingUrl: "https://meet.test/x" })).toContain(
			"LOCATION:https://meet.test/x"
		)
		expect(
			buildAppointmentIcs({ ...BASE, location: "Makati office", meetingUrl: "https://meet.test/x" })
		).toContain("LOCATION:Makati office")
	})

	it("omits optional properties rather than emitting empty values", () => {
		const ics = buildAppointmentIcs(BASE)

		expect(ics).not.toContain("DESCRIPTION:")
		expect(ics).not.toContain("LOCATION:")
	})

	it("folds long lines to 75 octets with a leading-space continuation", () => {
		const ics = buildAppointmentIcs({ ...BASE, title: "A".repeat(200) })

		for (const line of lines(ics)) {
			expect(Buffer.from(line, "utf8").length).toBeLessThanOrEqual(75)
		}
		// Continuations are marked by the single leading space.
		expect(ics).toContain("\r\n A")
	})

	it("never splits a multi-byte character across a fold", () => {
		const ics = buildAppointmentIcs({ ...BASE, title: "ñ".repeat(100) })

		// A split would leave a lone continuation byte that decodes to U+FFFD.
		expect(ics).not.toContain("�")
		for (const line of lines(ics)) {
			expect(Buffer.from(line, "utf8").length).toBeLessThanOrEqual(75)
		}
	})

	it("keeps the UID stable so re-sending updates the same calendar entry", () => {
		expect(appointmentIcsUid("appt-123", "quanbyit.com")).toBe(
			"qlegal-appointment-appt-123@quanbyit.com"
		)
		expect(buildAppointmentIcs(BASE)).toContain(appointmentIcsUid("appt-123", "quanbyit.com"))
	})

	it("produces an attachment the mail clients recognise as a calendar file", () => {
		const attachment = appointmentIcsAttachment(BASE)

		expect(attachment.filename).toBe("appointment.ics")
		expect(attachment.contentType).toBe("text/calendar; charset=utf-8; method=PUBLISH")
		expect(attachment.content.toString("utf8")).toContain("BEGIN:VCALENDAR")
	})
})
