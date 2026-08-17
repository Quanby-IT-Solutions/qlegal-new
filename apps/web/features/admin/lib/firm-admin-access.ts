export function canAccessFirmAdminPages(role: string | null | undefined): boolean {
	return role === "sub_org_admin"
}
