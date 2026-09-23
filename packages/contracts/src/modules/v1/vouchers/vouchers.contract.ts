import { oc } from "@orpc/contract"

import {
	BillerooVoucherGenerateWebhookSchema,
	BillerooVoucherRedeemWebhookSchema,
	BillerooVoucherWebhookAckSchema,
} from "./vouchers.schema.js"

/**
 * Billeroo voucher partner webhooks (inbound).
 * Register these public URLs with Billeroo:
 * - Generate: POST /api/v1/vouchers/billeroo/webhook/generate
 * - Redeem:   POST /api/v1/vouchers/billeroo/webhook/redeem
 */
export const vouchersContract = {
	billerooGenerateWebhook: oc
		.route({
			method: "POST",
			path: "/vouchers/billeroo/webhook/generate",
			summary: "Billeroo notification webhook — voucher generation",
			description:
				"Receives real-time voucher generation status after successful generation. Register this URL with Billeroo as the voucher generation webhook.",
			tags: ["Vouchers"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(BillerooVoucherGenerateWebhookSchema)
		.output(BillerooVoucherWebhookAckSchema),

	billerooRedeemWebhook: oc
		.route({
			method: "POST",
			path: "/vouchers/billeroo/webhook/redeem",
			summary: "Billeroo notification webhook — voucher redeem",
			description:
				"Receives real-time voucher redeem status and details. Register this URL with Billeroo as the redeem webhook.",
			tags: ["Vouchers"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(BillerooVoucherRedeemWebhookSchema)
		.output(BillerooVoucherWebhookAckSchema),
}
