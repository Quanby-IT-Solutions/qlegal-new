import type { users } from "@repo/db/schema"

import { currentBrand } from "@/common/brand/brand-context"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]

export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
/** Shown in chat UI — what this contact is for. */
export const ENA_SUPPORT_TAG = "Legal / notarial issues"

/**
 * Support contacts name the brand the client is talking to (`SET-3`).
 *
 * These were "QLegal Sales" and "Quanby Legal Tech Team" — fine until the same backend
 * started serving NotarioPH, where a client who has only ever seen NotarioPH opens the
 * chat list and finds four strangers from another company. The tags are *not* branded:
 * they are matching keys the web client compares against, so they stay literal.
 */
export function techSupportDisplayName(): string {
	return `${currentBrand().shortName} Tech Team`
}
/** Shown in chat UI — what this contact is for. */
export const QUANBY_TECH_SUPPORT_TAG = "Tech issues"

export function salesSupportDisplayName(): string {
	return `${currentBrand().shortName} Sales`
}
/** Shown in chat UI — what this contact is for. */
export const SALES_SUPPORT_TAG = "Sales & enterprise"

export function accountingSupportDisplayName(): string {
	return `${currentBrand().shortName} Accounting`
}
/** Shown in chat UI — what this contact is for. */
export const ACCOUNTING_SUPPORT_TAG = "Billing & payments"

export function warehouseSupportDisplayName(): string {
	return `${currentBrand().shortName} Token Warehouse`
}
/** Shown in chat UI — what this contact is for. */
export const WAREHOUSE_SUPPORT_TAG = "Token supply"

export function supportPeerPresentation(platformRole: PlatformRole | null | undefined): {
	displayName: string
	supportTag: string
} | null {
	if (platformRole === "admin") {
		return { displayName: ENA_SUPPORT_DISPLAY_NAME, supportTag: ENA_SUPPORT_TAG }
	}
	if (platformRole === "super_admin") {
		return { displayName: techSupportDisplayName(), supportTag: QUANBY_TECH_SUPPORT_TAG }
	}
	if (platformRole === "sales") {
		return { displayName: salesSupportDisplayName(), supportTag: SALES_SUPPORT_TAG }
	}
	if (platformRole === "accounting") {
		return { displayName: accountingSupportDisplayName(), supportTag: ACCOUNTING_SUPPORT_TAG }
	}
	if (platformRole === "warehouse") {
		return { displayName: warehouseSupportDisplayName(), supportTag: WAREHOUSE_SUPPORT_TAG }
	}
	return null
}

export function resolveSupportPeerDisplayName(
	platformRole: PlatformRole | null | undefined,
	rawName: string
): string {
	return supportPeerPresentation(platformRole)?.displayName ?? rawName
}

export function resolveSupportPeerTag(
	platformRole: PlatformRole | null | undefined
): string | null {
	return supportPeerPresentation(platformRole)?.supportTag ?? null
}
