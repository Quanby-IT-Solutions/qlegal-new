import type { Route } from "next"

export type SiteRole = "attorney_enp" | "client" | "admin"

interface NavItem {
	label: string
	href: Route<string>
	/** Roles that can see this item. Empty = visible to all authenticated users. */
	roles?: SiteRole[]
}

const enpNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Appointments", href: "/appointments" as Route },
	{ label: "Registry", href: "/registry" as Route },
	{ label: "QuickSign", href: "/quicksign" as Route },
	{ label: "Messages", href: "/messages" as Route },
	{ label: "Profile", href: "/profile" as Route },
]

const clientNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Find a Notary", href: "/find-notary" as Route },
	{ label: "My Appointments", href: "/appointments" as Route },
	{ label: "Signed", href: "/signed" as Route },
	{ label: "Messages", href: "/messages" as Route },
	{ label: "Profile", href: "/profile" as Route },
]

export const siteNavItems: NavItem[] = enpNavItems

export const adminNavItems: NavItem[] = [
	{ label: "Overview", href: "/admin" as Route },
	{ label: "Users", href: "/admin/users" as Route, roles: ["admin"] },
	{ label: "Sub-orgs", href: "/admin/sub-orgs" as Route, roles: ["admin"] },
	{ label: "Registry Oversight", href: "/admin/registry-oversight" as Route, roles: ["admin"] },
	{ label: "SC Sync Monitor", href: "/admin/sc-sync-monitor" as Route, roles: ["admin"] },
	{ label: "Identity Audit", href: "/admin/identity-audit" as Route, roles: ["admin"] },
	{ label: "Payments", href: "/admin/payments" as Route, roles: ["admin"] },
]

export function filterNavByRole(items: NavItem[], role: SiteRole | null): NavItem[] {
	if (items === siteNavItems) {
		if (role === "client") return clientNavItems
		return enpNavItems
	}

	if (!role) {
		return items.filter(item => !item.roles || item.roles.length === 0)
	}
	return items.filter(item => !item.roles || item.roles.length === 0 || item.roles.includes(role))
}
