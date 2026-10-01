import { oc } from "@orpc/contract"

import {
	GenerateQreditVouchersInputSchema,
	GenerateQreditVouchersResultSchema,
	ListQreditVouchersInputSchema,
	ListQreditVouchersResultSchema,
	QreditVoucherSchema,
	RedeemQreditVoucherInputSchema,
	RedeemQreditVoucherResultSchema,
	RevokeQreditVoucherInputSchema,
} from "./vouchers.schema.js"

export const vouchersContract = {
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
