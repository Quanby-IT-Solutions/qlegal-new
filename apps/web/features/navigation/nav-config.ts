import type { Route } from "next"

export type SiteRole =
	| "client"
	| "enp"
	| "admin"
	| "super_admin"
	| "sub_org_admin"
	| "secretary"
	| "witness"
	| "attorney_enp"

export interface NavItem {
	label: string
	/** Shorter label for the desktop header bar. */
	shortLabel?: string
	href: Route<string>
	roles?: SiteRole[]
	/** Desktop: show under the More menu instead of the main bar. */
	overflow?: boolean
}

export const clientNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Legal Templates", shortLabel: "Templates", href: "/legal-templates" as Route },
	{
		label: "Book Appointment",
		shortLabel: "Book",
		href: "/book-appointments" as Route,
	},
	{ label: "Recordings", href: "/recordings" as Route },
	{ label: "Signed", href: "/signed" as Route },
	{ label: "ENB Access", shortLabel: "ENB", href: "/enb-access" as Route },
	{ label: "Messages", href: "/messages" as Route },
	{ label: "Contract Agent", href: "/contract-copilot" as Route },
]

export const enpNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Appointments", href: "/appointments" as Route },
	{ label: "Recordings", href: "/recordings" as Route },
	{ label: "Notarial Book", shortLabel: "Notarial Book", href: "/registry" as Route },
	{ label: "ENB Access", shortLabel: "ENB", href: "/enb-access" as Route },
	{ label: "Legal Templates", href: "/legal-templates" as Route },
	{ label: "Messages", href: "/messages" as Route },
	{ label: "Contract Agent", href: "/contract-copilot" as Route },
]

/**
 * Admin portal nav.
 * - `super_admin` (Quanby): full platform ops including Sub-organizations lifecycle
 * - `admin` (Gorriceta): firm overview, ENPs, secretaries, credits, Firm members (no create sub-org)
 * - `sub_org_admin` (firm): overview + credits only
 */
export const adminNavItems: NavItem[] = [
	{
		label: "System",
		href: "/admin" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "Firm ENPs",
		shortLabel: "ENPs",
		href: "/admin/firm-enps" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Secretaries",
		href: "/admin/secretaries" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Platform credits",
		shortLabel: "Credits",
		href: "/admin/firm-credits" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "Commission Applications",
		shortLabel: "Commission",
		href: "/admin/commission-applications" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Users & Roles",
		shortLabel: "Users",
		href: "/admin/users" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Message Filters",
		shortLabel: "Filters",
		href: "/admin/content-filter" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Configuration",
		shortLabel: "Config",
		href: "/admin/settings" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Sub-organizations",
		shortLabel: "Sub-orgs",
		href: "/admin/sub-orgs" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Firm members",
		shortLabel: "Members",
		href: "/admin/sub-orgs" as Route,
		roles: ["admin"],
	},
	{
		label: "Compliance",
		href: "/admin/sc-sync-monitor" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Audit Trails",
		shortLabel: "Audit Trails",
		href: "/audit-trails" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Compliance Audit",
		shortLabel: "Audit",
		href: "/admin/compliance" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Reports",
		href: "/admin/payments" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Cancellation Analysis",
		shortLabel: "Cancellations",
		href: "/admin/cancellation-analytics" as Route,
		roles: ["super_admin"],
	},
]

export const secretaryNavItems: NavItem[] = [
	{ label: "Overview", href: "/secretary" as Route },
	{ label: "Requests", href: "/secretary/requests" as Route },
	{ label: "ENB Access", shortLabel: "ENB", href: "/secretary/enb-access" as Route },
	{ label: "Registry", href: "/secretary/registry" as Route },
	{ label: "Reports", href: "/secretary/reports" as Route },
	{ label: "Messages", href: "/secretary/messages" as Route },
]

export const witnessNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Sessions", href: "/appointments" as Route },
	{ label: "ENB Access", shortLabel: "ENB", href: "/enb-access" as Route },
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
		case "admin":
		case "super_admin":
		case "sub_org_admin":
			return adminNavItems.filter(
				item => !item.roles || (normalizedRole ? item.roles.includes(normalizedRole) : false)
			)
		case "secretary":
			return secretaryNavItems
		case "witness":
			return witnessNavItems
		default:
			return clientNavItems
	}
}

export function partitionNavItems(items: NavItem[]) {
	const primary = items.filter(item => !item.overflow)
	const overflow = items.filter(item => item.overflow)
	return { primary, overflow }
}

export function filterNavByRole(items: NavItem[], role: SiteRole | null): NavItem[] {
	return getNavItemsByRole(role)
}

export function isNavItemActive(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`)
}

export function navItemDisplayLabel(item: NavItem, compact = false): string {
	if (compact && item.shortLabel) return item.shortLabel
	return item.label
}
