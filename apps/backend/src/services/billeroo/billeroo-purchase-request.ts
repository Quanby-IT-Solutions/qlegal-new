import {
	BillerooPurchaseRequestBodySchema,
	BillerooPurchaseRequestResponseSchema,
	type BillerooPurchaseRequestBody,
	type BillerooPurchaseRequestResponseData,
} from "@repo/contracts"

import { billerooRequest } from "./billeroo.client"

/**
 * POST /voucher/purchase-request — create a Billeroo invoice for an ENP Qredit purchase.
 */
export async function billerooPurchaseRequest(
	input: BillerooPurchaseRequestBody
): Promise<BillerooPurchaseRequestResponseData> {
	const body = BillerooPurchaseRequestBodySchema.parse(input)
	const raw = await billerooRequest<unknown>("/voucher/purchase-request", {
		method: "POST",
		body: JSON.stringify(body),
	})
	const parsed = BillerooPurchaseRequestResponseSchema.parse(raw)
	return parsed.data
}
