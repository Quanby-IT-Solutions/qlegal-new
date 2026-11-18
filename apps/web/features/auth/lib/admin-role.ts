import { OPERATIONS_ADMIN_HOME } from "@/features/admin/lib/operations-admin-path"

/**
 * Roles that use the admin portal. The Operations Admin (`maxwell`) is one, but sees only the
 * allow-listed /admin pages (enforced by the proxy and the admin layout, T-008 RB3).
 */
export function isAdminRole(role: string | null | undefined): boolean {
	return (
		role === "admin" || role === "super_admin" || role === "sub_org_admin" || role === "maxwell"
	)
}

export type HomeHref =
	| "/admin"
	| typeof OPERATIONS_ADMIN_HOME
	| "/dashboard"
	| "/secretary"
	| "/warehouse"
	| "/accounting"
	| "/sales"

export function homeHrefForRole(role: string | null | undefined): HomeHref {
	if (role === "warehouse") return "/warehouse"
	if (role === "accounting") return "/accounting"
	if (role === "sales") return "/sales"
	if (role === "secretary") return "/secretary"
	// T-008: the Operations Admin lands on the allow-list's landing page (the QChat inbox).
	if (role === "maxwell") return OPERATIONS_ADMIN_HOME
	return isAdminRole(role) ? "/admin" : "/dashboard"
}
