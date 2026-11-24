export function canAccessFirmAdminPages(role: string | null | undefined): boolean {
	return role === "sub_org_admin"
}

/** Firm-shared billing arrangements: firm admin or firm (ENP) secretary. */
export function canManageFirmBilling(role: string | null | undefined): boolean {
	return role === "sub_org_admin" || role === "secretary"
}
