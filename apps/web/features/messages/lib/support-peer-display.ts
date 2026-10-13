import type { Conversation, DmPeer } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
export const ENA_SUPPORT_TAG = "Legal / notarial issues"

export const QUANBY_TECH_SUPPORT_DISPLAY_NAME = `${brand.shortName} Tech Team`
export const QUANBY_TECH_SUPPORT_TAG = "Tech issues"

export const SALES_SUPPORT_DISPLAY_NAME = `${brand.shortName} Sales`
export const SALES_SUPPORT_TAG = "Sales & enterprise"

export const ACCOUNTING_SUPPORT_DISPLAY_NAME = `${brand.shortName} Accounting`
export const ACCOUNTING_SUPPORT_TAG = "Billing & payments"

export const WAREHOUSE_SUPPORT_DISPLAY_NAME = `${brand.shortName} Token Warehouse`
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
