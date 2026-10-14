import type { users } from "@repo/db/schema"

import { DEFAULT_BRAND_PLATFORM_ID, platformBrandName } from "@/common/platform/platform-brand"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]

export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
/** Shown in chat UI — what this contact is for. */
export const ENA_SUPPORT_TAG = "Legal / notarial issues"

/** Shown in chat UI — what this contact is for. */
export const QUANBY_TECH_SUPPORT_TAG = "Tech issues"
/** Shown in chat UI — what this contact is for. */
export const SALES_SUPPORT_TAG = "Sales & enterprise"
/** Shown in chat UI — what this contact is for. */
export const ACCOUNTING_SUPPORT_TAG = "Billing & payments"
/** Shown in chat UI — what this contact is for. */
export const WAREHOUSE_SUPPORT_TAG = "Token supply"

/**
 * Support contact names carry the product name, so they follow the caller's platform:
 * QLegal keeps "QLegal Sales" and "Quanby Legal Tech Team"; NotarioPH gets "Notario.ph Sales"
 * and "Notario.ph Tech Team". The brand comes from the shared platform brand table.
 */
export function supportDisplayNames(
	platformId: string | null | undefined = DEFAULT_BRAND_PLATFORM_ID
) {
	const brand = platformBrandName(platformId)
	const isDefaultBrand =
		platformBrandName(platformId) === platformBrandName(DEFAULT_BRAND_PLATFORM_ID)
	return {
		tech: isDefaultBrand ? "Quanby Legal Tech Team" : `${brand} Tech Team`,
		sales: `${brand} Sales`,
		accounting: `${brand} Accounting`,
		warehouse: `${brand} Token Warehouse`,
	}
}

export function supportPeerPresentation(
	platformRole: PlatformRole | null | undefined,
	platformId: string | null | undefined = DEFAULT_BRAND_PLATFORM_ID
): {
	displayName: string
	supportTag: string
} | null {
	const names = supportDisplayNames(platformId)
	if (platformRole === "admin") {
		return { displayName: ENA_SUPPORT_DISPLAY_NAME, supportTag: ENA_SUPPORT_TAG }
	}
	if (platformRole === "super_admin") {
		return { displayName: names.tech, supportTag: QUANBY_TECH_SUPPORT_TAG }
	}
	if (platformRole === "sales") {
		return { displayName: names.sales, supportTag: SALES_SUPPORT_TAG }
	}
	if (platformRole === "accounting") {
		return { displayName: names.accounting, supportTag: ACCOUNTING_SUPPORT_TAG }
	}
	if (platformRole === "warehouse") {
		return { displayName: names.warehouse, supportTag: WAREHOUSE_SUPPORT_TAG }
	}
	return null
}

export function resolveSupportPeerDisplayName(
	platformRole: PlatformRole | null | undefined,
	rawName: string,
	platformId: string | null | undefined = DEFAULT_BRAND_PLATFORM_ID
): string {
	return supportPeerPresentation(platformRole, platformId)?.displayName ?? rawName
}

export function resolveSupportPeerTag(
	platformRole: PlatformRole | null | undefined
): string | null {
	return supportPeerPresentation(platformRole)?.supportTag ?? null
}
