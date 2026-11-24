/**
 * T-008 §3.4: the ONLY place a role value becomes words. The internal value `maxwell` is never
 * shown to anyone; its label is "Operations Admin". Exhaustive records, so a new role without a
 * label fails typecheck.
 */
export const PLATFORM_ROLES = [
	"none",
	"admin",
	"super_admin",
	"maxwell",
	"sub_org_admin",
	"secretary",
	"warehouse",
	"accounting",
	"sales",
] as const
export type PlatformRole = (typeof PLATFORM_ROLES)[number]

/** Non-staff account roles and list-only classifications that can be displayed. */
export type DisplayRole = PlatformRole | "enp" | "lawyer" | "client" | "applicant"

export const ROLE_LABEL = {
	super_admin: "Super Admin",
	maxwell: "Operations Admin",
	admin: "Admin",
	sub_org_admin: "Sub-org Admin",
	secretary: "Secretary",
	accounting: "Accounting",
	sales: "Sales",
	warehouse: "Warehouse",
	enp: "ENP",
	lawyer: "Lawyer",
	client: "Client",
	applicant: "Applicant",
	none: "No staff role",
} as const satisfies Record<DisplayRole, string>

/** Long form (account menu, profile). Admin is "Admin" everywhere (design Rev 1 R2). */
export const ROLE_LABEL_LONG = {
	...ROLE_LABEL,
	enp: "Electronic Notary Public",
} as const satisfies Record<DisplayRole, string>

/** Address-bar safe slugs; never the internal value. */
export const ROLE_URL_SLUG = {
	super_admin: "super-admin",
	maxwell: "operations-admin",
	admin: "admin",
	sub_org_admin: "sub-org-admin",
	secretary: "secretary",
	accounting: "accounting",
	sales: "sales",
	warehouse: "warehouse",
	enp: "enp",
	lawyer: "lawyer",
	client: "client",
	applicant: "applicant",
	none: "no-staff-role",
} as const satisfies Record<DisplayRole, string>

const FALLBACK_ROLE_LABEL = "Staff"

/** Label for any role value. Unknown values read "Staff", never the raw value. */
export function roleLabel(role: string | null | undefined, long = false): string {
	if (!role) return FALLBACK_ROLE_LABEL
	const map: Record<string, string> = long ? ROLE_LABEL_LONG : ROLE_LABEL
	return Object.prototype.hasOwnProperty.call(map, role) ? map[role]! : FALLBACK_ROLE_LABEL
}

/** Reverse of `ROLE_URL_SLUG`; null for unknown slugs. */
export function roleFromUrlSlug(slug: string | null | undefined): DisplayRole | null {
	if (!slug) return null
	for (const [role, s] of Object.entries(ROLE_URL_SLUG)) {
		if (s === slug) return role as DisplayRole
	}
	return null
}
