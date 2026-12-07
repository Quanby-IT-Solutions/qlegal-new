import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import type { SiteRole } from "@/features/navigation/nav-config"

/**
 * ENP/client roles live on session bootstrap (`/profile/bootstrap`), not on the Better Auth
 * session user row. Map API roles onto the site chrome role set.
 */
export function siteRoleFromUserProfile(
	role: UserProfile["role"] | SessionBootstrap["role"] | null | undefined
): SiteRole | null {
	switch (role) {
		case "client":
			return "client"
		case "enp":
			return "enp"
		case "admin":
			return "admin"
		case "super_admin":
			return "super_admin"
		case "sub_org_admin":
			return "admin"
		case "secretary":
			return "secretary"
		case "warehouse":
			return "warehouse"
		default:
			return null
	}
}

/** ENP portal chrome: session role is `enp`; `attorney_enp` is still accepted by nav. */
export function isEnpPortalRole(
	role: UserProfile["role"] | SessionBootstrap["role"] | null | undefined
): boolean {
	return siteRoleFromUserProfile(role) === "enp" || role === "attorney_enp"
}
