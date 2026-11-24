import { ENP_VAT_RATE, type IntegrationEnpTaxStatus } from "@repo/contracts"

import { formatEnpName } from "./qredit-usage"

export type EnpTaxStatusRow = {
	userId: string
	prefix: string | null
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
	vatRegistrationType: "vat" | "non_vat"
	tin: string | null
	updatedAt: Date
}

/** Map one ENP profile row to the billing tax-status item. `enpId` is the `/external/enps` item id. */
export function mapEnpTaxStatus(row: EnpTaxStatusRow): IntegrationEnpTaxStatus {
	const vatRegistrationType = row.vatRegistrationType === "vat" ? "vat" : "non_vat"
	const vatRegistered = vatRegistrationType === "vat"
	const tin = row.tin?.trim() ? row.tin.trim() : null

	return {
		enpId: row.userId,
		userId: row.userId,
		name: formatEnpName({
			prefix: row.prefix,
			firstName: row.firstName,
			middleName: row.middleName,
			lastName: row.lastName,
			suffix: row.suffix,
		}),
		vatRegistrationType,
		vatRegistered,
		vatRate: vatRegistered ? ENP_VAT_RATE : 0,
		tin,
		updatedAt: row.updatedAt.toISOString(),
	}
}
