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
	title: string
	description?: string | null
	scheduledAt: Date
	durationMinutes: number
	location?: string | null
	meetingUrl?: string | null
	calendarTimeZone: string
	clientEmail?: string | null
	enpEmail?: string | null
}

/** Google event IDs are restricted to lower-case alpha-numeric characters and hyphens. */
export function googleCalendarEventId(appointmentId: string): string {
	const normalized = appointmentId.toLowerCase().replace(/[^a-z0-9-]+/g, "-")
	return `qlegal-${normalized}`.slice(0, 1024)
}

export function buildGoogleCalendarEvent(input: GoogleCalendarEventInput): GoogleCalendarEvent {
	const end = new Date(input.scheduledAt.getTime() + input.durationMinutes * 60_000)
	const attendees = [input.clientEmail, input.enpEmail]
		.filter((email): email is string => Boolean(email?.trim()))
		.map(email => email.trim().toLowerCase())
		.filter((email, index, all) => all.indexOf(email) === index)
		.map(email => ({ email }))

	const location = input.location?.trim() || input.meetingUrl?.trim() || undefined

	return {
		summary: "QLegal Appointment",
		description: `QLegal appointment ${input.appointmentId}`,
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
