import { z } from "zod"

import { PaymentIntentStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const PaymentIntentSchema = z.object({
	id: z.string(),
	userId: z.string(),
	amount: z.number().positive(),
	currency: z.string().default("PHP"),
	status: PaymentIntentStatusEnum,
	description: z.string(),
	referenceNumber: z.string().nullable(),
	paymentMethod: z.string().nullable(),
	paidAt: z.string().nullable(),
	...TimestampFields,
})

export const CreatePaymentIntentSchema = z.object({
	amount: z.number().positive(),
	currency: z.string().default("PHP"),
	description: z.string().min(1),
})

export const PaymentIdSchema = z.object({
	id: z.coerce.string(),
})

export type PaymentIntent = z.infer<typeof PaymentIntentSchema>
export type CreatePaymentIntent = z.infer<typeof CreatePaymentIntentSchema>
