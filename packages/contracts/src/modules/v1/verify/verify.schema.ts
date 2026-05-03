import { z } from "zod"

import { TimestampFields } from "../shared/schemas.js"

export const VerifyDocumentInputSchema = z.object({
	qrCode: z.string().optional(),
	documentId: z.string().optional(),
	actNumber: z.string().optional(),
})

export const VerifyDocumentResultSchema = z.object({
	isValid: z.boolean(),
	documentId: z.string().nullable(),
	actNumber: z.string().nullable(),
	title: z.string().nullable(),
	enpName: z.string().nullable(),
	executedAt: z.string().nullable(),
	verifiedAt: z.string(),
	reason: z.string().nullable(),
	...TimestampFields,
})

export type VerifyDocumentResult = z.infer<typeof VerifyDocumentResultSchema>
