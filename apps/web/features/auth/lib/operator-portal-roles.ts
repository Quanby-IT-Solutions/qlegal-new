export function isSalesOperator(role: string | null | undefined): boolean {
	return role === "sales" || role === "super_admin"
}

export function isAccountingOperator(role: string | null | undefined): boolean {
	return (
		role === "accounting" ||
		role === "super_admin" ||
		role === "admin" ||
		role === "sub_org_admin"
	)
}
