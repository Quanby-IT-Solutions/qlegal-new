import {
	BillerooCompanyUpsertRequestSchema,
	BillerooCompanyUpsertResponseSchema,
	type BillerooCompanyUpsertItem,
} from "@repo/contracts"

import { billerooRequest } from "./billeroo.client"

/**
 * Create or update Billeroo merchant company records for ENPs.
 * AltPayNet uses one endpoint for both: PUT /voucher/company.
 */
export async function billerooUpsertCompanies(items: BillerooCompanyUpsertItem[]): Promise<void> {
	const body = JSON.stringify(BillerooCompanyUpsertRequestSchema.parse({ data: items }))
	const raw = await billerooRequest<unknown>("/voucher/company", { method: "PUT", body })
	BillerooCompanyUpsertResponseSchema.parse(raw)
}
