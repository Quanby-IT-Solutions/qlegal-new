import type { users } from "@repo/db/schema"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]

export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
/** Shown in chat UI — what this contact is for. */
export const ENA_SUPPORT_TAG = "Legal / notarial issues"

/**
 * Support contacts are QLegal's, on both front doors (`SET-3`).
 *
 * These names do *not* follow the brand, deliberately. The teams behind them are one set
 * of people answering both doors, and a client who is told to email "NotarioPH Accounting"
 * about an invoice that says QLegal has been given two names for one desk. The product is
 * white-labelled; the support organisation is not.
 *
 * The tags are matching keys the web client compares against — they are not labels, and
 * they must not move for any reason.
 */
export const QUANBY_TECH_SUPPORT_DISPLAY_NAME = "QLegal Tech Team"
/** Shown in chat UI — what this contact is for. */
export const QUANBY_TECH_SUPPORT_TAG = "Tech issues"

export const SALES_SUPPORT_DISPLAY_NAME = "QLegal Sales"
/** Shown in chat UI — what this contact is for. */
export const SALES_SUPPORT_TAG = "Sales & enterprise"

export const ACCOUNTING_SUPPORT_DISPLAY_NAME = "QLegal Accounting"
/** Shown in chat UI — what this contact is for. */
export const ACCOUNTING_SUPPORT_TAG = "Billing & payments"

export const WAREHOUSE_SUPPORT_DISPLAY_NAME = "QLegal Token Warehouse"
/** Shown in chat UI — what this contact is for. */
export const WAREHOUSE_SUPPORT_TAG = "Token supply"

export function supportPeerPresentation(platformRole: PlatformRole | null | undefined): {
	displayName: string
	supportTag: string
} | null {
	if (platformRole === "admin") {
		return { displayName: ENA_SUPPORT_DISPLAY_NAME, supportTag: ENA_SUPPORT_TAG }
	}
	// T-008 §6.2: an Operations Admin is presented to clients as the same team as super admins.
	if (platformRole === "super_admin" || platformRole === "maxwell") {
		return { displayName: QUANBY_TECH_SUPPORT_DISPLAY_NAME, supportTag: QUANBY_TECH_SUPPORT_TAG }
	}
	if (platformRole === "sales") {
		return { displayName: SALES_SUPPORT_DISPLAY_NAME, supportTag: SALES_SUPPORT_TAG }
	}
	if (platformRole === "accounting") {
		return { displayName: ACCOUNTING_SUPPORT_DISPLAY_NAME, supportTag: ACCOUNTING_SUPPORT_TAG }
	}
	if (platformRole === "warehouse") {
		return { displayName: WAREHOUSE_SUPPORT_DISPLAY_NAME, supportTag: WAREHOUSE_SUPPORT_TAG }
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
