export function isAdminRole(role: string | null | undefined): boolean {
	return role === "admin" || role === "super_admin" || role === "sub_org_admin"
}

export type HomeHref =
	| "/admin"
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
	return isAdminRole(role) ? "/admin" : "/dashboard"
}
