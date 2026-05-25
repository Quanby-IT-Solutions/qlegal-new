import type { Route } from "next"

export type SiteRole = "client" | "enp" | "ena" | "admin" | "witness" | "attorney_enp"

export interface NavItem {
	label: string
	href: Route<string>
	roles?: SiteRole[]
}

export const clientNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Appointments", href: "/appointments" as Route },
	{ label: "Registry", href: "/registry" as Route },
	{ label: "QuickSign", href: "/quicksign" as Route },
	{ label: "Messages", href: "/messages" as Route },
]

export const enpNavItems: NavItem[] = [
	{ label: "Practice", href: "/dashboard" as Route },
	{ label: "Sessions", href: "/appointments" as Route },
	{ label: "Calendar & Availability", href: "/profile?focus=calendar" as Route },
	{ label: "Notarial Book", href: "/registry?view=book" as Route },
	{ label: "Documents", href: "/signed" as Route },
	{ label: "Clients", href: "/appointments?view=clients" as Route },
	{ label: "Messages", href: "/messages" as Route },
]

export const enaNavItems: NavItem[] = [
	{ label: "Overview", href: "/admin" as Route },
	{ label: "Organizations", href: "/admin/sub-orgs" as Route },
	{ label: "Support", href: "/admin/identity-audit" as Route },
	{ label: "Reports", href: "/admin/payments" as Route },
	{ label: "Messages", href: "/messages" as Route },
]

export const adminNavItems: NavItem[] = [
	{ label: "System", href: "/admin" as Route },
	{ label: "Users & Roles", href: "/admin/users" as Route },
	{ label: "Configuration", href: "/admin/settings" as Route },
	{ label: "Audit & Logs", href: "/admin/identity-audit" as Route },
	{ label: "Compliance", href: "/admin/sc-sync-monitor" as Route },
	{ label: "Reports", href: "/admin/payments" as Route },
]

export const witnessNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Sessions", href: "/appointments" as Route },
	{ label: "Messages", href: "/messages" as Route },
]

export const siteNavItems: NavItem[] = clientNavItems

export function getNavItemsByRole(role: SiteRole | null): NavItem[] {
	const normalizedRole = role === "attorney_enp" ? "enp" : role
	switch (normalizedRole) {
		case "client":
			return clientNavItems
		case "enp":
			return enpNavItems
		case "ena":
			return enaNavItems
		case "admin":
			return adminNavItems
		case "witness":
			return witnessNavItems
		default:
			return clientNavItems
	}
}

export function filterNavByRole(items: NavItem[], role: SiteRole | null): NavItem[] {
	return getNavItemsByRole(role)
}
