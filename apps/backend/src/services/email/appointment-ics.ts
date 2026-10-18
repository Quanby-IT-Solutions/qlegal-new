/**
 * RFC 5545 iCalendar payload for a confirmed appointment.
 *
 * Attached to appointment emails so any calendar app — Outlook, Apple Calendar, Thunderbird —
 * can add the appointment in one click, without the OAuth integration that Google Calendar sync
 * requires. This is a one-way publish, not a sync: later reschedules need a fresh email.
 *
 * Pure and dependency-free so the output can be asserted byte-for-byte in tests.
 */

export interface AppointmentIcsInput {
	appointmentId: string
	title: string
	scheduledAt: Date
	durationMinutes: number
	description?: string | null
	location?: string | null
	meetingUrl?: string | null
	enpName?: string | null
	appointmentUrl?: string | null
	/** Host used to qualify the UID, e.g. "quanbyit.com". */
	uidDomain: string
	/** Overridable for deterministic tests. */
	now?: Date
}

/** `YYYYMMDDTHHMMSSZ` in UTC, the only form every client reads without a VTIMEZONE block. */
function toIcsUtc(value: Date): string {
	return `${value
		.toISOString()
		.replace(/[-:]/g, "")
		.replace(/\.\d{3}/, "")}`
}

/** Escape per RFC 5545 §3.3.11. Backslash first, or it double-escapes the others. */
function escapeText(value: string): string {
	return value
		.replaceAll("\\", "\\\\")
		.replaceAll(";", "\\;")
		.replaceAll(",", "\\,")
		.replaceAll(/\r\n|\r|\n/g, "\\n")
}

/**
 * Fold to 75 octets per RFC 5545 §3.1, continuing with a leading space.
 * Measured in UTF-8 bytes, not characters, so multi-byte titles cannot overflow the limit,
 * and a multi-byte character is never split across the fold.
 */
function foldLine(line: string): string {
	const bytes = Buffer.from(line, "utf8")
	if (bytes.length <= 75) return line

	const parts: string[] = []
	let start = 0
	// 75 octets on the first line; continuations carry a leading space, so 74 of payload.
	let limit = 75
	while (start < bytes.length) {
		let end = Math.min(start + limit, bytes.length)
		// Back off so the slice never ends mid-character.
		while (end > start && end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end--
		parts.push(bytes.subarray(start, end).toString("utf8"))
		start = end
		limit = 74
	}
	return parts.join("\r\n ")
}

export function appointmentIcsUid(appointmentId: string, uidDomain: string): string {
	return `qlegal-appointment-${appointmentId}@${uidDomain}`
}

export function buildAppointmentIcs(input: AppointmentIcsInput): string {
	const start = input.scheduledAt
	const end = new Date(start.getTime() + Math.max(1, input.durationMinutes) * 60_000)
	const location = input.location?.trim() || input.meetingUrl?.trim() || ""

	const description = [
		input.description?.trim(),
		input.enpName?.trim() ? `Notary public: ${input.enpName.trim()}` : "",
		input.meetingUrl?.trim() ? `Join: ${input.meetingUrl.trim()}` : "",
		input.appointmentUrl?.trim() ? `Appointment details: ${input.appointmentUrl.trim()}` : "",
	]
		.filter(Boolean)
		.join("\n")

	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Quanby Legal//QLegal//EN",
		"CALSCALE:GREGORIAN",
		// PUBLISH, not REQUEST: this is an "add to my calendar" file, not an RSVP invitation.
		// REQUEST makes clients show accept/decline and expects the sender to be the organizer,
		// which misrepresents a notification email and is handled inconsistently across clients.
		"METHOD:PUBLISH",
		"BEGIN:VEVENT",
		`UID:${appointmentIcsUid(input.appointmentId, input.uidDomain)}`,
		`DTSTAMP:${toIcsUtc(input.now ?? new Date())}`,
		`DTSTART:${toIcsUtc(start)}`,
		`DTEND:${toIcsUtc(end)}`,
		`SUMMARY:${escapeText(input.title.trim() || "QLegal appointment")}`,
		...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
		...(location ? [`LOCATION:${escapeText(location)}`] : []),
		"STATUS:CONFIRMED",
		"SEQUENCE:0",
		"TRANSP:OPAQUE",
		"END:VEVENT",
		"END:VCALENDAR",
	]

	// CRLF throughout, including a trailing break — required by RFC 5545 §3.1.
	return `${lines.map(foldLine).join("\r\n")}\r\n`
}

/** Attachment descriptor for the email adapters. */
export function appointmentIcsAttachment(input: AppointmentIcsInput): {
	filename: string
	content: Buffer
	contentType: string
} {
	return {
		filename: "appointment.ics",
		content: Buffer.from(buildAppointmentIcs(input), "utf8"),
		contentType: "text/calendar; charset=utf-8; method=PUBLISH",
	}
}
