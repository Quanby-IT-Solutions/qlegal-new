import {
	BillerooCompanyUpsertRequestSchema,
	BillerooCompanyUpsertResponseSchema,
	type BillerooCompanyUpsertItem,
} from "@repo/contracts"

import { BillerooHttpError, billerooRequest } from "./billeroo.client"

/** Billeroo's PUT only updates existing companies; unknown codes come back as this 422. */
function isUnknownCompanyError(e: unknown): boolean {
	return e instanceof BillerooHttpError && e.status === 422 && /does not exist/i.test(e.detail)
}

/**
 * Upsert Billeroo merchant company records for ENPs. The documented PUT /voucher/company only
 * updates existing codes; for unknown codes we try POST /voucher/company (described, but not
 * clearly documented, as the company sync endpoint) and keep the PUT error if that fails too.
 */
export async function billerooUpsertCompanies(items: BillerooCompanyUpsertItem[]): Promise<void> {
	const body = JSON.stringify(BillerooCompanyUpsertRequestSchema.parse({ data: items }))
	let raw: unknown
	try {
		raw = await billerooRequest<unknown>("/voucher/company", { method: "PUT", body })
	} catch (e) {
		if (!isUnknownCompanyError(e)) throw e
		try {
			raw = await billerooRequest<unknown>("/voucher/company", { method: "POST", body })
		} catch (postError) {
			const postMsg = postError instanceof Error ? postError.message : String(postError)
			throw new BillerooHttpError(
				`${(e as BillerooHttpError).message} (POST fallback also failed: ${postMsg})`,
				(e as BillerooHttpError).status,
				(e as BillerooHttpError).detail
			)
		}
	}
	BillerooCompanyUpsertResponseSchema.parse(raw)
}
