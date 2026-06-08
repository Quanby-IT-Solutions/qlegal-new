import { z } from "zod"

import { AppointmentNotarizationTypeEnum } from "../appointments/appointments.schema.js"
import { EnbAccessRequestOutcomeEnum } from "../registry/enb-compliance.schema.js"

export const SignedDocumentCtcRequestSchema = z.object({
	id: z.string(),
	outcome: EnbAccessRequestOutcomeEnum,
	refusalReason: z.string().nullable(),
	requestedAt: z.string(),
	decidedAt: z.string().nullable(),
})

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
	/** Latest certified true copy request for this document, if any. */
	ctcRequest: SignedDocumentCtcRequestSchema.nullable(),
})

export const RequestCertifiedTrueCopySchema = z.object({
	appointmentId: z.string().uuid(),
	documentFileId: z.string().min(1),
	requesterAddress: z.string().min(1).max(1000),
	lawfulPurpose: z.string().min(3).max(2000),
	signatureImageData: z
		.string()
		.min(32)
		.max(600_000)
		.refine(v => v.startsWith("data:image/"), "Signature image must be a data URL"),
})

export type SignedDocument = z.infer<typeof SignedDocumentSchema>
export type SignedDocumentCtcRequest = z.infer<typeof SignedDocumentCtcRequestSchema>
export type RequestCertifiedTrueCopy = z.infer<typeof RequestCertifiedTrueCopySchema>
