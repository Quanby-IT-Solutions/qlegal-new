import {
	BillerooCompanyUpsertRequestSchema,
	BillerooCompanyUpsertResponseSchema,
	type BillerooCompanyUpsertItem,
} from "@repo/contracts"

import { billerooRequest } from "./billeroo.client"

/**
 * PUT /voucher/company — upsert Billeroo merchant company records for ENPs.
 */
export async function billerooUpsertCompanies(items: BillerooCompanyUpsertItem[]): Promise<void> {
	const body = BillerooCompanyUpsertRequestSchema.parse({ data: items })
	const raw = await billerooRequest<unknown>("/voucher/company", {
		method: "PUT",
		body: JSON.stringify(body),
	})
	BillerooCompanyUpsertResponseSchema.parse(raw)
}
