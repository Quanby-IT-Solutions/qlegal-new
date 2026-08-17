const ADMIN_USERNAME_EMAILS = {
	admin: "admin@qlegal.local",
	superadmin: "superadmin@qlegal.local",
} as const

export type AdminUsername = keyof typeof ADMIN_USERNAME_EMAILS

export function resolveAdminUsernameEmail(username: string): string | null {
	const normalized = username.trim().toLowerCase()
	if (normalized === ADMIN_USERNAME_EMAILS.admin) return ADMIN_USERNAME_EMAILS.admin
	if (normalized === ADMIN_USERNAME_EMAILS.superadmin) return ADMIN_USERNAME_EMAILS.superadmin
	if (normalized === "admin" || normalized === "superadmin")
		return ADMIN_USERNAME_EMAILS[normalized]
	if (normalized.includes("@")) return normalized
	return null
}
