import { z } from "zod"

/**
 * Billeroo Voucher API — inbound notification webhooks + outbound request schemas.
 * Docs: https://documenter.getpostman.com/view/30081999/2sBXVcntNE
 */

/** POST Notification Webhook for Voucher Redeem — Billeroo → integrator. */
export const BillerooVoucherRedeemWebhookSchema = z.object({
	timestamp: z.string().min(1),
	transactionReference: z.string().min(1),
	companyCode: z.string().min(1),
	/** Billeroo sends a number here but a string on Inquire Redeem; accept both. */
	voucherAmount: z.union([z.number(), z.string()]).optional(),
	voucherReference: z.union([z.string().min(1), z.array(z.string())]).optional(),
	statusCode: z.string().min(1),
	statusDescription: z.string().optional(),
})

/**
 * POST Notification Webhook for Generate Voucher — Billeroo → integrator.
 * The docs describe `{ timestamp, invoiceReference, invoiceAmount, voucherCount, companyCode }`,
 * but Billeroo's test API sends `{ reference, status: "PAID" }` where `reference` is our
 * purchase-request merchant reference. Accept either shape.
 */
export const BillerooVoucherGenerateWebhookSchema = z
	.object({
		timestamp: z.string().optional(),
		invoiceReference: z.string().min(1).optional(),
		invoiceAmount: z.coerce.number().optional(),
		voucherCount: z.coerce.number().optional(),
		companyCode: z.string().min(1).optional(),
		reference: z.string().min(1).optional(),
		status: z.string().optional(),
	})
	.refine(p => Boolean(p.invoiceReference || p.reference), {
		message: "invoiceReference or reference is required",
		path: ["reference"],
	})

export const BillerooVoucherWebhookAckSchema = z.object({
	ok: z.literal(true),
})

/** PUT /voucher/company — upsert ENP merchant companies. */
export const BillerooCompanyUpsertItemSchema = z.object({
	code: z.string().min(1),
	email: z.string().min(1),
	name: z.string().min(1),
	status: z.number().int(),
})

/** PUT body: `{ data: Company[] }` (matches Billeroo Postman / working curl). */
export const BillerooCompanyUpsertRequestSchema = z.object({
	data: z.array(BillerooCompanyUpsertItemSchema).min(1),
})

export const BillerooCompanyUpsertResponseSchema = z.object({
	timestamp: z.string().optional(),
	status: z.number().optional(),
	message: z.string().optional(),
	path: z.string().optional(),
	data: z.union([z.string(), z.unknown()]).optional(),
})

/** POST /voucher/purchase-request — create invoice before TLPE checkout. */
export const BillerooPurchaseRequestBodySchema = z.object({
	companyCode: z.string().min(1),
	companyName: z.string().min(1),
	contact: z.string().min(1),
	email: z.string().min(1),
	firstName: z.string().min(1),
	lastName: z.string().min(1),
	reference: z.string().min(1),
	totalAmount: z.number(),
	voucherCount: z.number().int().positive(),
	voucherFee: z.number().positive(),
})

export const BillerooPurchaseRequestResponseDataSchema = z.object({
	code: z.string().optional(),
	message: z.string().optional(),
	timestamp: z.string().optional(),
	/** Billeroo invoice reference (e.g. INV-000658). */
	reference: z.string().min(1),
	merchantReference: z.string().optional(),
})

export const BillerooPurchaseRequestResponseSchema = z.object({
	timestamp: z.string().optional(),
	status: z.number().optional(),
	message: z.string().optional(),
	path: z.string().optional(),
	data: BillerooPurchaseRequestResponseDataSchema,
})

export type BillerooVoucherRedeemWebhook = z.infer<typeof BillerooVoucherRedeemWebhookSchema>
export type BillerooVoucherGenerateWebhook = z.infer<typeof BillerooVoucherGenerateWebhookSchema>
export type BillerooVoucherWebhookAck = z.infer<typeof BillerooVoucherWebhookAckSchema>
export type BillerooCompanyUpsertItem = z.infer<typeof BillerooCompanyUpsertItemSchema>
export type BillerooCompanyUpsertRequest = z.infer<typeof BillerooCompanyUpsertRequestSchema>
export type BillerooPurchaseRequestBody = z.infer<typeof BillerooPurchaseRequestBodySchema>
export type BillerooPurchaseRequestResponse = z.infer<typeof BillerooPurchaseRequestResponseSchema>
export type BillerooPurchaseRequestResponseData = z.infer<
	typeof BillerooPurchaseRequestResponseDataSchema
>
