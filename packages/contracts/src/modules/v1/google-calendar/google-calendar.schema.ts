import { z } from "zod"

export const GoogleCalendarConnectionStatusSchema = z.enum([
	"not_connected",
	"connected",
	"reauthorize_required",
	"disconnected",
])

export const GoogleCalendarConnectionSchema = z.object({
	status: GoogleCalendarConnectionStatusSchema,
	googleEmail: z.string().email().nullable(),
	selectedCalendarId: z.string().nullable(),
	selectedCalendarName: z.string().nullable(),
	selectedCalendarTimeZone: z.string().nullable(),
	lastValidatedAt: z.string().nullable(),
	lastError: z.string().nullable(),
})

export const GoogleCalendarSchema = z.object({
	id: z.string(),
	name: z.string(),
	description: z.string().nullable(),
	timeZone: z.string().nullable(),
	primary: z.boolean(),
})

export const GoogleCalendarAvailabilityInputSchema = z.object({
	start: z.string().datetime({ offset: true }),
	end: z.string().datetime({ offset: true }),
	calendarId: z.string().trim().min(1).max(512).optional(),
	targetUserId: z.string().trim().min(1).max(255).optional(),
})

export const GoogleCalendarBusyPeriodSchema = z.object({
	start: z.string(),
	end: z.string(),
})

export const GoogleCalendarAvailabilitySchema = z.object({
	calendarId: z.string(),
	busy: z.array(GoogleCalendarBusyPeriodSchema),
})

export type GoogleCalendarAvailabilityInput = z.infer<typeof GoogleCalendarAvailabilityInputSchema>
