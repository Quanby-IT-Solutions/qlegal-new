import type { Conversation, DmPeer } from "@repo/contracts"

/**
 * Support contacts are QLegal's, on both front doors (`SET-3`).
 *
 * These names do *not* follow the brand, deliberately: the teams behind them are one set
 * of people answering both doors, and a client told to write to "NotarioPH Accounting"
 * about an invoice that says QLegal has been given two names for one desk. They mirror
 * `apps/backend/src/modules/v1/messages/lib/support-peer-display.ts`, which is what the
 * chat list actually renders — these are the copy around it.
 */
export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
export const ENA_SUPPORT_TAG = "Legal / notarial issues"

export const QUANBY_TECH_SUPPORT_DISPLAY_NAME = "QLegal Tech Team"
export const QUANBY_TECH_SUPPORT_TAG = "Tech issues"

export const SALES_SUPPORT_DISPLAY_NAME = "QLegal Sales"
export const SALES_SUPPORT_TAG = "Sales & enterprise"

export const ACCOUNTING_SUPPORT_DISPLAY_NAME = "QLegal Accounting"
export const ACCOUNTING_SUPPORT_TAG = "Billing & payments"

export const WAREHOUSE_SUPPORT_DISPLAY_NAME = "QLegal Token Warehouse"
export const WAREHOUSE_SUPPORT_TAG = "Token supply"

export function getPeerSupportTag(
	conversation: Conversation,
	currentUserId: string
): string | null {
	const idx = conversation.participantIds.findIndex(id => id !== currentUserId)
	const i = idx >= 0 ? idx : 0
	return conversation.participantSupportTags?.[i] ?? null
}

export function isTechSupportTag(tag: string | null | undefined): boolean {
	return tag === QUANBY_TECH_SUPPORT_TAG
}

export function isLegalSupportTag(tag: string | null | undefined): boolean {
	return tag === ENA_SUPPORT_TAG
}

export function isSalesSupportTag(tag: string | null | undefined): boolean {
	return tag === SALES_SUPPORT_TAG
}

export function isAccountingSupportTag(tag: string | null | undefined): boolean {
	return tag === ACCOUNTING_SUPPORT_TAG
}

export function isWarehouseSupportTag(tag: string | null | undefined): boolean {
	return tag === WAREHOUSE_SUPPORT_TAG
}

export function findSalesSupportPeer(peers: DmPeer[]): DmPeer | null {
	return peers.find(peer => isSalesSupportTag(peer.supportTag)) ?? null
}

export function findTechSupportPeer(peers: DmPeer[]): DmPeer | null {
	return peers.find(peer => isTechSupportTag(peer.supportTag)) ?? null
}
