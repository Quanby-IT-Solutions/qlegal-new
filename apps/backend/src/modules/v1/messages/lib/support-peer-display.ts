import type { users } from "@repo/db/schema"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]

export const ENA_SUPPORT_DISPLAY_NAME = "Electronic Notarial Admin"
export const ENA_SUPPORT_TAG = "Supreme Court ENA"

export const QUANBY_TECH_SUPPORT_DISPLAY_NAME = "Quanby Legal Tech Team"
export const QUANBY_TECH_SUPPORT_TAG = "Quanby Legal tech"

export function supportPeerPresentation(platformRole: PlatformRole | null | undefined): {
	displayName: string
	supportTag: string
} | null {
	if (platformRole === "admin") {
		return { displayName: ENA_SUPPORT_DISPLAY_NAME, supportTag: ENA_SUPPORT_TAG }
	}
	if (platformRole === "super_admin") {
		return { displayName: QUANBY_TECH_SUPPORT_DISPLAY_NAME, supportTag: QUANBY_TECH_SUPPORT_TAG }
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
