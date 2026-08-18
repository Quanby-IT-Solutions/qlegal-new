export function isAdminRole(role: string | null | undefined): boolean {
	return role === "admin" || role === "super_admin" || role === "sub_org_admin"
}

export function homeHrefForRole(
	role: string | null | undefined
): "/admin" | "/dashboard" | "/secretary" | "/warehouse" {
	if (role === "warehouse") return "/warehouse"
	if (role === "secretary") return "/secretary"
	return isAdminRole(role) ? "/admin" : "/dashboard"
}
