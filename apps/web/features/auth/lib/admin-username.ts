const ADMIN_USERNAME_EMAILS = {
	admin: "admin@qlegal.local",
	superadmin: "superadmin@qlegal.local",
	warehouse: "warehouse@qlegal.local",
	accounting: "accounting@qlegal.local",
	sales: "sales@qlegal.local",
} as const

export type AdminUsername = keyof typeof ADMIN_USERNAME_EMAILS

export function resolveAdminUsernameEmail(username: string): string | null {
	const normalized = username.trim().toLowerCase()
	if (normalized === ADMIN_USERNAME_EMAILS.admin) return ADMIN_USERNAME_EMAILS.admin
	if (normalized === ADMIN_USERNAME_EMAILS.superadmin) return ADMIN_USERNAME_EMAILS.superadmin
	if (normalized === ADMIN_USERNAME_EMAILS.warehouse) return ADMIN_USERNAME_EMAILS.warehouse
	if (normalized === ADMIN_USERNAME_EMAILS.accounting) return ADMIN_USERNAME_EMAILS.accounting
	if (normalized === ADMIN_USERNAME_EMAILS.sales) return ADMIN_USERNAME_EMAILS.sales
	if (
		normalized === "admin" ||
		normalized === "superadmin" ||
		normalized === "warehouse" ||
		normalized === "accounting" ||
		normalized === "sales"
	)
		return ADMIN_USERNAME_EMAILS[normalized]
	if (normalized.includes("@")) return normalized
	return null
}

export function resolveWarehouseUsernameEmail(username: string): string | null {
	const normalized = username.trim().toLowerCase()
	if (normalized === ADMIN_USERNAME_EMAILS.warehouse) return ADMIN_USERNAME_EMAILS.warehouse
	if (normalized === "warehouse") return ADMIN_USERNAME_EMAILS.warehouse
	return null
}

export function resolveAccountingUsernameEmail(username: string): string | null {
	const normalized = username.trim().toLowerCase()
	if (normalized === ADMIN_USERNAME_EMAILS.accounting) return ADMIN_USERNAME_EMAILS.accounting
	if (normalized === "accounting") return ADMIN_USERNAME_EMAILS.accounting
	if (normalized.includes("@")) return normalized
	return null
}

export function resolveSalesUsernameEmail(username: string): string | null {
	const normalized = username.trim().toLowerCase()
	if (normalized === ADMIN_USERNAME_EMAILS.sales) return ADMIN_USERNAME_EMAILS.sales
	if (normalized === "sales") return ADMIN_USERNAME_EMAILS.sales
	if (normalized.includes("@")) return normalized
	return null
}
