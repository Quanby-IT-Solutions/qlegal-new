import { oc } from "@orpc/contract"

import {
	BillerooVoucherGenerateWebhookSchema,
	BillerooVoucherRedeemWebhookSchema,
	BillerooVoucherWebhookAckSchema,
	GenerateQreditVouchersInputSchema,
	GenerateQreditVouchersResultSchema,
	ListQreditVouchersInputSchema,
	ListQreditVouchersResultSchema,
	QreditVoucherSchema,
	RedeemQreditVoucherInputSchema,
	RedeemQreditVoucherResultSchema,
	RevokeQreditVoucherInputSchema,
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

	generate: oc
		.route({
			method: "POST",
			path: "/vouchers/generate",
			summary: "Generate a batch of single-use Qredit voucher codes (superadmin)",
			tags: ["Vouchers"],
		})
		.input(GenerateQreditVouchersInputSchema)
		.output(GenerateQreditVouchersResultSchema),

	list: oc
		.route({
			method: "GET",
			path: "/vouchers",
			summary: "List Qredit voucher codes (superadmin)",
			tags: ["Vouchers"],
		})
		.input(ListQreditVouchersInputSchema)
		.output(ListQreditVouchersResultSchema),

	revoke: oc
		.route({
			method: "POST",
			path: "/vouchers/revoke",
			summary: "Revoke an unredeemed Qredit voucher code (superadmin)",
			tags: ["Vouchers"],
		})
		.input(RevokeQreditVoucherInputSchema)
		.output(QreditVoucherSchema),

	redeem: oc
		.route({
			method: "POST",
			path: "/vouchers/redeem",
			summary: "Redeem a Qredit voucher code into the ENP's personal wallet",
			tags: ["Vouchers"],
		})
		.input(RedeemQreditVoucherInputSchema)
		.output(RedeemQreditVoucherResultSchema),
}
