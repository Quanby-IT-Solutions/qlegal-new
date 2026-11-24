import { z } from "zod"

import {
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
	consultationTimeBlockQredits,
} from "../tokens/session-token-charge-estimate.js"
import {
	STAFF_OFW_PHONE_MESSAGING_OPTIONS,
	mapStaffOfwPracticeAreas,
} from "./staff-ofw-registration-intake.js"

export const STAFF_OFW_BOOKING_SOURCE = "sales_ofw_international" as const

export const StaffConsultationSearchClientsInputSchema = z.object({
	search: z.string().trim().min(1).max(120),
	limit: z.coerce.number().int().min(1).max(25).optional().default(10),
})

export const StaffConsultationClientOptionSchema = z.object({
	userId: z.string().min(1),
	name: z.string(),
	email: z.string().email().nullable(),
	image: z.string().nullable(),
})

export const StaffConsultationSearchProfessionalsInputSchema = z.object({
	search: z.string().trim().min(1).max(120),
	limit: z.coerce.number().int().min(1).max(25).optional().default(10),
})

export const StaffConsultationProfessionalOptionSchema = z.object({
	userId: z.string().min(1),
	name: z.string(),
	email: z.string().email().nullable(),
	image: z.string().nullable(),
	/** True when commission-approved ENP; false for consultation-only lawyer. */
	isEnp: z.boolean(),
})

export const StaffConsultationOpenSlotsInputSchema = z.object({
	enpId: z.string().min(1),
	from: z.string().datetime().optional(),
	to: z.string().datetime().optional(),
})

export const StaffConsultationOpenSlotsResultSchema = z.object({
	/** ISO start times for available 30-min consultation slots. */
	slots: z.array(z.string().datetime({ offset: true })),
	timeZone: z.string().nullable(),
	slotDurationMinutes: z.number().int().positive(),
})

export const StaffOfwPhoneMessagingSchema = z.enum(STAFF_OFW_PHONE_MESSAGING_OPTIONS)

export const CreateStaffOfwConsultationInputSchema = z
	.object({
		clientUserId: z.string().min(1),
		enpUserId: z.string().min(1),
		scheduledAt: z.string().datetime({ offset: true }),
		countryOfResidence: z.string().trim().min(1).max(120),
		areasOfPractice: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
		legalConcern: z.string().trim().min(1).max(2000),
		phone1CountryCode: z.string().trim().min(1).max(8),
		phone1: z.string().trim().min(1).max(40),
		phone1Messaging: StaffOfwPhoneMessagingSchema,
		phone2CountryCode: z.string().trim().min(1).max(8).optional(),
		phone2: z.string().trim().min(1).max(40).optional(),
		phone2Messaging: StaffOfwPhoneMessagingSchema.optional(),
		jobTitle: z.string().trim().max(120).optional(),
		company: z.string().trim().max(200).optional(),
		registrationPreferredTimesNote: z.string().trim().max(1000).optional(),
	})
	.superRefine((value, ctx) => {
		const hasPhone2 = Boolean(value.phone2?.trim())
		if (hasPhone2 && !value.phone2CountryCode?.trim()) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["phone2CountryCode"],
				message: "Phone 2 country code is required when Phone 2 is provided",
			})
		}
	})
	.transform(value => ({
		...value,
		areasOfPractice: mapStaffOfwPracticeAreas(value.areasOfPractice),
		jobTitle: value.jobTitle?.trim() ? value.jobTitle.trim() : undefined,
		company: value.company?.trim() ? value.company.trim() : undefined,
		registrationPreferredTimesNote: value.registrationPreferredTimesNote?.trim()
			? value.registrationPreferredTimesNote.trim()
			: undefined,
		phone2: value.phone2?.trim() ? value.phone2.trim() : undefined,
		phone2CountryCode: value.phone2CountryCode?.trim()
			? value.phone2CountryCode.trim()
			: undefined,
		phone2Messaging: value.phone2?.trim() ? value.phone2Messaging : undefined,
	}))

export const CreateStaffOfwConsultationResultSchema = z.object({
	appointmentId: z.string().min(1),
	scheduledAt: z.string().datetime({ offset: true }),
	durationMinutes: z.literal(CONSULTATION_DEFAULT_DURATION_MINUTES),
	clientFeePhp: z.literal(0),
	enpQredits: z.number().positive(),
	bookingSource: z.literal(STAFF_OFW_BOOKING_SOURCE),
})

/** Fixed promo estimate for the staff OFW scheduler UI (overseas × 50%). */
export function staffOfwConsultationEnpQredits(
	durationMinutes: number = CONSULTATION_DEFAULT_DURATION_MINUTES
): number {
	return consultationTimeBlockQredits(durationMinutes, {
		isInPhilippines: false,
		timeMultiplier: STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
	})
}

export type StaffConsultationSearchClientsInput = z.infer<
	typeof StaffConsultationSearchClientsInputSchema
>
export type StaffConsultationClientOption = z.infer<typeof StaffConsultationClientOptionSchema>
export type StaffConsultationSearchProfessionalsInput = z.infer<
	typeof StaffConsultationSearchProfessionalsInputSchema
>
export type StaffConsultationProfessionalOption = z.infer<
	typeof StaffConsultationProfessionalOptionSchema
>
export type StaffConsultationOpenSlotsInput = z.infer<typeof StaffConsultationOpenSlotsInputSchema>
export type StaffConsultationOpenSlotsResult = z.infer<
	typeof StaffConsultationOpenSlotsResultSchema
>
export type CreateStaffOfwConsultationInput = z.infer<typeof CreateStaffOfwConsultationInputSchema>
export type CreateStaffOfwConsultationResult = z.infer<
	typeof CreateStaffOfwConsultationResultSchema
>

export {
	STAFF_OFW_EXTERNAL_PRACTICE_AREA_ALIASES,
	STAFF_OFW_PHONE_MESSAGING_LABELS,
	STAFF_OFW_PHONE_MESSAGING_OPTIONS,
	STAFF_OFW_REGISTRATION_NOTES_HEADER,
	formatStaffOfwRegistrationNotes,
	mapStaffOfwPracticeArea,
	mapStaffOfwPracticeAreas,
	parseStaffOfwRegistrationNotes,
	staffOfwPhoneToE164,
	type ParsedStaffOfwRegistrationNotes,
	type StaffOfwPhoneMessaging,
	type StaffOfwRegistrationIntakeFields,
} from "./staff-ofw-registration-intake.js"
