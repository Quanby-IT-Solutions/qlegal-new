import { createHash } from "node:crypto"

export interface GoogleCalendarEvent {
	summary: string
	description: string
	location?: string
	start: { dateTime: string; timeZone: string }
	end: { dateTime: string; timeZone: string }
	attendees?: Array<{ email: string }>
	extendedProperties?: {
		private?: Record<string, string>
	}
}

export interface GoogleCalendarEventInput {
	appointmentId: string
	appointmentPurpose: "notarization" | "consultation"
	sessionMode: "remote" | "in_person" | "hybrid"
	title: string
	description?: string | null
	scheduledAt: Date
	durationMinutes: number
	location?: string | null
	meetingUrl?: string | null
	appointmentUrl?: string | null
	calendarTimeZone: string
	clientEmail?: string | null
	enpEmail?: string | null
}

function appointmentCalendarLabel(input: GoogleCalendarEventInput): string {
	if (input.appointmentPurpose === "consultation") return "Consultation"
	if (input.sessionMode === "in_person") return "IEN Appointment"
	if (input.sessionMode === "remote") return "REN Appointment"
	return "Hybrid IEN/REN Appointment"
}

/** Google event IDs use the lower-case base32hex alphabet (a-v and 0-9). */
export function googleCalendarEventId(appointmentId: string): string {
	return createHash("sha256").update(appointmentId).digest("hex").slice(0, 32)
}

export function buildGoogleCalendarEvent(input: GoogleCalendarEventInput): GoogleCalendarEvent {
	const end = new Date(input.scheduledAt.getTime() + input.durationMinutes * 60_000)
	const attendees = [input.clientEmail, input.enpEmail]
		.filter((email): email is string => Boolean(email?.trim()))
		.map(email => email.trim().toLowerCase())
		.filter((email, index, all) => all.indexOf(email) === index)
		.map(email => ({ email }))

	const location = input.location?.trim() || input.meetingUrl?.trim() || undefined
	const appointmentUrl = input.appointmentUrl?.trim()
	const appointmentLabel = appointmentCalendarLabel(input)

	return {
		summary: `NotarioPH ${appointmentLabel}`,
		description: [
			`NotarioPH ${appointmentLabel.toLowerCase()} ${input.appointmentId}`,
			...(appointmentUrl ? [`Appointment link: ${appointmentUrl}`] : []),
		].join("\n"),
		...(location ? { location } : {}),
		start: {
			dateTime: input.scheduledAt.toISOString(),
			timeZone: input.calendarTimeZone,
		},
		end: {
			dateTime: end.toISOString(),
			timeZone: input.calendarTimeZone,
		},
		...(attendees.length > 0 ? { attendees } : {}),
		extendedProperties: {
			private: { qlegalAppointmentId: input.appointmentId },
		},
	}
}
