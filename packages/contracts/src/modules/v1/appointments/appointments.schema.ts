import { z } from "zod"

import { AppointmentStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const AppointmentNotarizationTypeEnum = z.enum([
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"copy_certification",
	"signature_witnessing",
])

export const AppointmentSessionModeEnum = z.enum(["remote", "in_person", "hybrid"])

export const AppointmentSchema = z.object({
	id: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	enpId: z.string(),
	enpName: z.string(),
	title: z.string(),
	description: z.string().nullable(),
	status: AppointmentStatusEnum,
	scheduledAt: z.string(),
	durationMinutes: z.number().int().positive(),
	location: z.string().nullable(),
	/** @deprecated Prefer sessionMode; kept for older mocks */
	isVirtual: z.boolean(),
	meetingUrl: z.string().nullable(),
	notes: z.string().nullable(),
	notarizationType: AppointmentNotarizationTypeEnum,
	sessionMode: AppointmentSessionModeEnum,
	declineReason: z.string().nullable().optional(),
	documentsCount: z.number().int().nonnegative(),
	canStart: z.boolean(),
	canRejoin: z.boolean(),
	...TimestampFields,
})

export const CreateAppointmentSchema = z.object({
	clientId: z.string(),
	title: z.string().min(1),
	description: z.string().optional(),
	scheduledAt: z.string(),
	durationMinutes: z.number().int().positive().default(60),
	location: z.string().optional(),
	isVirtual: z.boolean().default(false),
	meetingUrl: z.string().url().optional(),
})

export const AppointmentIdSchema = z.object({
	id: z.coerce.string(),
})

export const UpdateAppointmentStatusSchema = z.object({
	id: z.coerce.string(),
	status: AppointmentStatusEnum,
	declineReason: z.string().min(1).optional(),
})

export type Appointment = z.infer<typeof AppointmentSchema>
export type CreateAppointment = z.infer<typeof CreateAppointmentSchema>
