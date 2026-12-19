import type { Route } from "next"

import { documentRevisionsEnabled } from "@/features/notarized-revisions/lib/revisions-flag"

export type SiteRole =
	| "client"
	| "enp"
	| "admin"
	| "super_admin"
	/** Operations Admin (T-008); the internal role value never appears in web copy. */
	| "operations_admin"
	| "sub_org_admin"
	| "secretary"
	| "warehouse"
	| "witness"
	| "attorney_enp"

export interface NavItem {
	label: string
	/** Shorter label for the desktop header bar. */
	shortLabel?: string
	href: Route<string>
	/** Exact matching is for section landing pages whose href prefixes sibling routes. */
	activeMatch?: "exact" | "prefix"
	roles?: SiteRole[]
	/** Desktop: show under the More menu instead of the main bar. */
	overflow?: boolean
}

export const clientNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Templates", href: "/templates" as Route },
	{
		// The page holds notarizations, consultations, appointments and principal signing;
		// "Upload" named one of the four and nothing a consultation does.
		label: "Transactions",
		href: "/transactions" as Route,
	},
	{ label: "Batch Upload", href: "/batch-notarization" as Route },
	{ label: "Recordings", href: "/recordings" as Route },
	{ label: "Notarized", href: "/notarized" as Route },
	// ENB Access lives under admin (ENA) — not principal/client nav.
	{ label: "QChat", href: "/qchat" as Route },
	{ label: "Billing statements", href: "/billing-statements" as Route, overflow: true },
	// Contract Agent is temporarily disabled on the public branch.
	// { label: "Contract Agent", href: "/contract-copilot" as Route },
]

export const enpNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Appointments", href: "/appointments" as Route },
	{ label: "Available Documents", href: "/available-documents" as Route },
	{ label: "Transactions", href: "/transactions" as Route },
	{ label: "Batch Upload", href: "/batch-notarization" as Route },
	{ label: "Notarized", href: "/notarized" as Route },
	{ label: "Recordings", href: "/recordings" as Route },
	{ label: "Notarial Book (ENB)", shortLabel: "Notarial Book (ENB)", href: "/registry" as Route },
	// ENB Access lives under admin (ENA) — ENP reviews pending requests from Registry.
	{ label: "Templates", href: "/templates" as Route },
	{ label: "QChat", href: "/qchat" as Route },
	{ label: "Billing accounts", href: "/billing-accounts" as Route, overflow: true },
	{ label: "Notarial Request", href: "/notarial-request" as Route, overflow: true },
	// Contract Agent is temporarily disabled on the public branch.
	// { label: "Contract Agent", href: "/contract-copilot" as Route },
]

export interface EnpNavSection {
	id: "overview" | "notary-work" | "my-documents" | "account-tools"
	label: string
	/** One-line caption under the heading that says whose documents the section holds. */
	caption?: string
	hrefs: readonly string[]
}

/**
 * ENP portal sidebar grouped by the role the ENP is acting in. Labels and routes are
 * unchanged; only the grouping, section captions and per-item helper text are ENP-specific.
 * - /recordings lists sessions where the user is the ENP or the client
 *   (appointments.service listAllMeetingRecordings), and its ENP copy covers sessions they ran.
 * - /signed lists only appointments where the user is the client
 *   (signed.service listDocuments: where clientUserId = user), so it is the ENP's own documents.
 */
export const enpNavSections: readonly EnpNavSection[] = [
	{ id: "overview", label: "Overview", hrefs: ["/dashboard"] },
	{
		id: "notary-work",
		label: "Notary work",
		caption: "Documents you notarize for clients",
		hrefs: [
			"/appointments",
			"/available-documents",
			"/recordings",
			"/registry",
			"/enb-access",
			"/templates",
			"/notarial-request",
		],
	},
	{
		id: "my-documents",
		label: "My documents",
		caption: "Documents you want notarized yourself",
		hrefs: ["/transactions", "/batch-notarization", "/notarized"],
	},
	{ id: "account-tools", label: "Account & tools", hrefs: ["/qchat", "/billing-accounts"] },
]

/** Lawyer (consultations-only) portal: same sections without the notarial book / ENB tools. */
export const lawyerNavSections: readonly EnpNavSection[] = enpNavSections.map(section => ({
	...section,
	hrefs: section.hrefs.filter(href => href !== "/registry" && href !== "/enb-access"),
}))

/** Hover/focus helper text for each ENP sidebar item. */
export const enpNavHelpTextByHref: Record<string, string> = {
	"/dashboard": "Your overview of upcoming sessions, requests and activity.",
	"/appointments": "Sessions and document reviews clients booked with you, including free OFW consultations.",
	"/available-documents": "Documents clients submitted for you to review and notarize.",
	"/recordings": "Video recordings of your notarization sessions.",
	"/registry": "Your Electronic Notarial Book of notarial acts.",
	"/enb-access": "Requests to access your notarial book entries.",
	"/templates": "Document templates you can use and share.",
	"/transactions": "Your own requests: upload a document you want notarized, or book a session.",
	"/batch-notarization": "Review, quote, and seal enterprise document batches (up to 100 PDFs).",
	"/notarized": "Your own documents that have been notarized.",
	"/qchat": "Chat with clients and support.",
	"/billing-accounts": "Your billing accounts and statements.",
	"/notarial-request": "Certified true copy requests you filed, and requests addressed to you.",
}

/** Hover/focus helper text for each client sidebar item. */
export const clientNavHelpTextByHref: Record<string, string> = {
	"/dashboard": "Your overview of upcoming sessions, requests and activity.",
	"/templates": "Document templates you can use for notarization.",
	"/transactions": "Book a notarization or upload a document for review.",
	"/recordings": "Video recordings of your notarization sessions.",
	"/notarized": "Your documents that have been notarized.",
	"/qchat": "Chat with your notary and support.",
	"/billing-statements": "Your billing statements and payment history.",
}

export const adminNavItems: NavItem[] = [
	{
		label: "System",
		href: "/admin" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "QChat",
		href: "/admin/messages" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "Commission Applications",
		shortLabel: "Commission",
		href: "/admin/commission-applications" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "Commission Certificates",
		shortLabel: "Certificates",
		href: "/admin/commission-certificates" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Lawyer Verifications",
		shortLabel: "Lawyers",
		href: "/admin/lawyer-verifications" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Users & Roles",
		shortLabel: "Users",
		href: "/admin/users" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Professionals",
		href: "/admin/professionals" as Route,
		roles: ["super_admin"],
	},
	{
		label: "OFW consultations",
		shortLabel: "OFW consults",
		href: "/admin/schedule-consultation" as Route,
		roles: ["super_admin"],
	},
	{
		label: "ENP Onboarding",
		shortLabel: "ENP Onboarding",
		href: "/admin/sub-orgs" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Enterprise Management",
		shortLabel: "Enterprises",
		href: "/admin/enterprises" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "Secretaries",
		href: "/admin/secretaries" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Secretary logs",
		shortLabel: "Sec. logs",
		href: "/admin/secretary-logs" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Firm branding",
		shortLabel: "Branding",
		href: "/admin/branding" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Clients",
		shortLabel: "Clients",
		href: "/admin/clients" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Bookings",
		shortLabel: "Bookings",
		href: "/admin/bookings" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Billing arrangements",
		shortLabel: "Billing",
		href: "/admin/billing-accounts" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Enterprise intake",
		shortLabel: "Intake",
		href: "/admin/intake" as Route,
		roles: ["sub_org_admin"],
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
		roles: ["admin", "super_admin"],
	},
	{
		label: "Integration API keys",
		shortLabel: "API keys",
		href: "/admin/integration-api-keys" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "PayMongo accounts",
		shortLabel: "PayMongo",
		href: "/admin/paymongo-accounts" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Compliance",
		href: "/admin/sc-sync-monitor" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "KYC",
		shortLabel: "KYC",
		href: "/admin/identity-audit" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "eKYC review",
		shortLabel: "eKYC",
		href: "/admin/inhouse-kyc-review" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Audit Trails",
		shortLabel: "Audit Trails",
		href: "/admin/audit-trails" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Notarization Logs",
		shortLabel: "Logs",
		href: "/admin/notarization-logs" as Route,
		roles: ["super_admin"],
	},
	// T-015: Super Admin only, and hidden while the corrected-copy flag is off.
	...(documentRevisionsEnabled()
		? [
				{
					label: "Notarized Documents",
					shortLabel: "Notarized",
					href: "/admin/notarized-documents" as Route,
					roles: ["super_admin"],
				} satisfies NavItem,
			]
		: []),
	{
		label: "DocOnChain Backfill",
		shortLabel: "Backfill",
		href: "/admin/notarized-document-backfill" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Consultation Logs",
		shortLabel: "Consult",
		href: "/admin/consultation-logs" as Route,
		roles: ["super_admin"],
	},
	{
		label: "ENP Notarial Books",
		shortLabel: "Books",
		href: "/admin/enp-notarial-books" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Submit SCP Date",
		shortLabel: "SCP Date",
		href: "/admin/submit-scp-date" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Compliance Audit",
		shortLabel: "Audit",
		href: "/admin/compliance" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "ENB Access",
		shortLabel: "ENB",
		href: "/admin/enb-access" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "CTC Requests",
		shortLabel: "CTC",
		href: "/admin/ctc-requests" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Notarial Requests",
		shortLabel: "Notarial",
		href: "/admin/notarial-requests" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Reports",
		href: "/admin/payments" as Route,
		roles: ["admin", "super_admin", "sub_org_admin"],
	},
	{
		label: "ENP Performance",
		shortLabel: "ENP perf",
		href: "/admin/enp-performance" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Qredit consumption",
		shortLabel: "Qredits",
		href: "/admin/token-transactions" as Route,
		roles: ["super_admin"],
	},
	{
		label: "ENP Qredit usage",
		shortLabel: "ENP usage",
		href: "/admin/qredit-usage" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Free Qredits",
		shortLabel: "Free",
		href: "/admin/free-qredits" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Token allocations",
		shortLabel: "Allocations",
		href: "/admin/token-allocations" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Postpaid statements",
		shortLabel: "Postpaid",
		href: "/admin/postpaid-statements" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Qredit vouchers",
		shortLabel: "Vouchers",
		href: "/admin/vouchers" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Qredit bank transfers",
		shortLabel: "Transfers",
		href: "/admin/qredit-bank-transfers" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Recording extensions",
		shortLabel: "Extensions",
		href: "/admin/recording-extensions" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Firm Qredits",
		shortLabel: "Qredits",
		href: "/admin/tokens" as Route,
		roles: ["sub_org_admin"],
	},
	{
		label: "Chatbot",
		shortLabel: "Chatbot",
		href: "/admin/chatbot" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Orders",
		shortLabel: "Orders",
		href: "/admin/orders" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Document Vault Sync",
		shortLabel: "Vault Sync",
		href: "/admin/doconchain-parent-org" as Route,
		roles: ["super_admin"],
	},
	{
		label: "Cancellation Analysis",
		shortLabel: "Cancellations",
		href: "/admin/cancellation-analytics" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Daily Document Analytics",
		shortLabel: "Daily Docs",
		href: "/admin/daily-document-appointment-analytics" as Route,
		roles: ["admin", "super_admin"],
	},
	{
		label: "Session usage",
		shortLabel: "Sessions",
		href: "/admin/session-usage" as Route,
		roles: ["super_admin"],
	},
	{
		label: "DocOnChain credits",
		shortLabel: "DC credits",
		href: "/admin/doconchain-credits" as Route,
		roles: ["super_admin"],
	},
]

export const secretaryNavItems: NavItem[] = [
	{ label: "Overview", href: "/secretary" as Route, activeMatch: "exact" },
	{ label: "Schedules", href: "/secretary/availability" as Route },
	{ label: "Requests", href: "/secretary/requests" as Route },
	{
		label: "Record requests",
		shortLabel: "Records",
		href: "/secretary/record-requests" as Route,
	},
	{ label: "Notarial Book (ENB)", href: "/secretary/registry" as Route },
	{
		label: "Billing arrangements",
		shortLabel: "Billing",
		href: "/secretary/billing-accounts" as Route,
	},
	{ label: "Reports", href: "/secretary/reports" as Route },
	{ label: "QChat", href: "/secretary/messages" as Route },
]

export const warehouseNavItems: NavItem[] = [
	{ label: "Token supply", href: "/warehouse" as Route, activeMatch: "exact" },
	{ label: "QChat", href: "/warehouse/messages" as Route },
]

export const accountingNavItems: NavItem[] = [
	{ label: "Payments", href: "/accounting/payments" as Route },
	{ label: "Token transactions", href: "/accounting/token-transactions" as Route },
	{ label: "ENP Qredit usage", href: "/accounting/qredit-usage" as Route },
	{ label: "ENP monthly bills", href: "/accounting/postpaid-statements" as Route },
	{ label: "Free Qredits", href: "/accounting/free-qredits" as Route },
	{ label: "Waive requests", href: "/accounting/waive-requests" as Route },
	{ label: "Qredit bank transfers", href: "/accounting/qredit-bank-transfers" as Route },
	{ label: "ENP notarial books", href: "/accounting/enp-notarial-books" as Route },
	{ label: "QChat", href: "/accounting/messages" as Route },
]

export const salesNavItems: NavItem[] = [
	{ label: "Sales inquiries", href: "/sales/leads" as Route },
	{ label: "OFW consultations", href: "/sales/schedule-consultation" as Route },
	{ label: "Events", href: "/sales/events" as Route },
	{ label: "Orders", href: "/sales/orders" as Route },
	{ label: "ENP partner applications", href: "/sales/enp-partner-applications" as Route },
	{ label: "QChat", href: "/sales/messages" as Route },
]

export const witnessNavItems: NavItem[] = [
	{ label: "Dashboard", href: "/dashboard" as Route },
	{ label: "Sessions", href: "/appointments" as Route },
	{ label: "ENB Access", shortLabel: "ENB", href: "/enb-access" as Route },
	{ label: "QChat", href: "/qchat" as Route },
]

export const siteNavItems: NavItem[] = clientNavItems

/** T-008 design §4: the Operations Admin sidebar, exactly these five, in this order. */
export const operationsAdminNavItems: NavItem[] = [
	{ label: "QChat", href: "/admin/messages" as Route },
	{
		label: "Commission Certificates",
		shortLabel: "Certificates",
		href: "/admin/commission-certificates" as Route,
	},
	{ label: "Users & Roles", shortLabel: "Users", href: "/admin/users" as Route },
	{ label: "Waive Requests", href: "/admin/postpaid-statements" as Route },
	{ label: "Professionals", href: "/admin/professionals" as Route },
]

export function getNavItemsByRole(role: SiteRole | null): NavItem[] {
	const normalizedRole = role === "attorney_enp" ? "enp" : role
	switch (normalizedRole) {
		case "client":
			return clientNavItems
		case "enp":
			return enpNavItems
		case "operations_admin":
			return operationsAdminNavItems
		case "admin":
		case "super_admin":
		case "sub_org_admin":
			return adminNavItems.filter(item => !item.roles || item.roles.includes(normalizedRole))
		case "secretary":
			return secretaryNavItems
		case "warehouse":
			return warehouseNavItems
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

export function isNavItemActive(
	pathname: string,
	href: string,
	activeMatch: NavItem["activeMatch"] = "prefix"
): boolean {
	if (activeMatch === "exact") return pathname === href
	return pathname === href || pathname.startsWith(`${href}/`)
}

export function navItemDisplayLabel(item: NavItem, compact = false): string {
	if (compact && item.shortLabel) return item.shortLabel
	return item.label
}
