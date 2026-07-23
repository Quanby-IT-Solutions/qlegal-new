import type { SiteRole } from "@/features/navigation/nav-config"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { QUANBY_BRAND } from "@/features/home/lib/quanby-brand"

/** Quanby platform operator — default app theme, full ops sidebar. */
export function isQuanbySuperAdmin(role: SiteRole | null | undefined): boolean {
	return role === "super_admin"
}

/** Gorriceta white-label admin portal (platform admin or firm org admin). */
export function isGorricetaAdminPortal(role: SiteRole | null | undefined): boolean {
	return role === "admin" || role === "sub_org_admin"
}

export function adminPortalBrand(role: SiteRole | null | undefined) {
	if (isQuanbySuperAdmin(role)) {
		return {
			kind: "quanby" as const,
			brand: QUANBY_BRAND,
			shellClass: "admin-quanby",
			portalLabel: QUANBY_BRAND.portalLabel,
		}
	}
	return {
		kind: "gorriceta" as const,
		brand: LANDING_BRAND,
		shellClass: "admin-gorriceta",
		portalLabel: "Admin Portal",
	}
}
