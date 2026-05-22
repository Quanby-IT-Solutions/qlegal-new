import { z } from "zod"

import { AppointmentNotarizationTypeEnum } from "../appointments/appointments.schema.js"

export const SignedDocumentSchema = z.object({
	/** Stable key: `{appointmentId}:{documentFileId}` */
	id: z.string(),
	appointmentId: z.string(),
	documentFileId: z.string(),
	documentTitle: z.string(),
	documentType: z.string().nullable(),
	enpId: z.string(),
	enpName: z.string(),
	appointmentKind: z.enum(["standard", "quicksign"]),
	notarizationType: AppointmentNotarizationTypeEnum,
	completedAt: z.string(),
})

export type SignedDocument = z.infer<typeof SignedDocumentSchema>
