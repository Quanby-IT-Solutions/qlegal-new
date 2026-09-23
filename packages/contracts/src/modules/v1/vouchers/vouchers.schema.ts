import { z } from "zod"

/**
 * Billeroo Voucher API — inbound notification webhooks.
 * Docs: https://documenter.getpostman.com/view/30081999/2sBXVcntNE
 */

/** POST Notification Webhook for Voucher Redeem — Billeroo → integrator. */
export const BillerooVoucherRedeemWebhookSchema = z.object({
	timestamp: z.string().min(1),
	transactionReference: z.string().min(1),
	companyCode: z.string().min(1),
	voucherAmount: z.number().optional(),
	voucherReference: z.string().min(1).optional(),
	statusCode: z.string().min(1),
	statusDescription: z.string().min(1),
})

/** POST Notification Webhook for Generate Voucher — Billeroo → integrator. */
export const BillerooVoucherGenerateWebhookSchema = z.object({
	timestamp: z.string().min(1),
	invoiceReference: z.string().min(1),
	invoiceAmount: z.number(),
	voucherCount: z.number(),
	companyCode: z.string().min(1),
})

export const BillerooVoucherWebhookAckSchema = z.object({
	ok: z.literal(true),
})

export type BillerooVoucherRedeemWebhook = z.infer<typeof BillerooVoucherRedeemWebhookSchema>
export type BillerooVoucherGenerateWebhook = z.infer<typeof BillerooVoucherGenerateWebhookSchema>
export type BillerooVoucherWebhookAck = z.infer<typeof BillerooVoucherWebhookAckSchema>
