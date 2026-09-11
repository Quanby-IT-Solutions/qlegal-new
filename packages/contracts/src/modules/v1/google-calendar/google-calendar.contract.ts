import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	GoogleCalendarAvailabilityInputSchema,
	GoogleCalendarAvailabilitySchema,
	GoogleCalendarConnectionSchema,
	GoogleCalendarSchema,
} from "./google-calendar.schema.js"

export const googleCalendarContract = {
	status: oc
		.route({
			method: "GET",
			path: "/google-calendar/status",
			summary: "Get the current user's Google Calendar connection",
			tags: ["Google Calendar"],
		})
		.output(GoogleCalendarConnectionSchema),

	calendars: oc
		.route({
			method: "GET",
			path: "/google-calendar/calendars",
			summary: "List calendars available to the current user",
			tags: ["Google Calendar"],
		})
		.output(z.array(GoogleCalendarSchema)),

	selectCalendar: oc
		.route({
			method: "POST",
			path: "/google-calendar/calendar",
			summary: "Select the destination calendar for appointments",
			tags: ["Google Calendar"],
		})
		.input(z.object({ calendarId: z.string().trim().min(1).max(512) }))
		.output(GoogleCalendarConnectionSchema),

	disconnect: oc
		.route({
			method: "POST",
			path: "/google-calendar/disconnect",
			summary: "Disconnect the current user's Google Calendar",
			tags: ["Google Calendar"],
		})
		.output(GoogleCalendarConnectionSchema),

	availability: oc
		.route({
			method: "POST",
			path: "/google-calendar/availability",
			summary: "Check Google Calendar free/busy availability",
			tags: ["Google Calendar"],
		})
		.input(GoogleCalendarAvailabilityInputSchema)
		.output(GoogleCalendarAvailabilitySchema),
}
