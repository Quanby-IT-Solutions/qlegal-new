import { describe, expect, it } from "vitest"

import { ENTERPRISE_SECRETARY_HREFS } from "@/features/secretary/lib/secretary-kind-context"

import {
	clientNavItems,
	enpNavHelpTextByHref,
	enpNavItems,
	enpNavSections,
	getNavItemsByRole,
	isNavItemActive,
	lawyerNavSections,
} from "./nav-config"

describe("isNavItemActive", () => {
	it("does not mark exact-match nav items active on child routes", () => {
		expect(isNavItemActive("/secretary/requests", "/secretary", "exact")).toBe(false)
	})

	it("keeps prefix matching for nav sections with nested pages", () => {
		expect(isNavItemActive("/secretary/requests/detail-1", "/secretary/requests")).toBe(true)
	})
})

describe("secretary navigation", () => {
	it("includes firm billing arrangements for secretaries", () => {
		expect(getNavItemsByRole("secretary")).toContainEqual(
			expect.objectContaining({
				href: "/secretary/billing-accounts",
				label: "Billing arrangements",
			})
		)
	})

	it("keeps billing arrangements out of the enterprise secretary surface", () => {
		expect(ENTERPRISE_SECRETARY_HREFS.has("/secretary/billing-accounts")).toBe(false)
	})

	it("exposes the notarial book registry to enterprise secretaries", () => {
		expect(ENTERPRISE_SECRETARY_HREFS.has("/secretary/registry")).toBe(true)
		expect(getNavItemsByRole("secretary")).toContainEqual(
			expect.objectContaining({
				href: "/secretary/registry",
				label: "Notarial Book (ENB)",
			})
		)
	})

	it("does not expose the removed secretary ENB Access page", () => {
		expect(getNavItemsByRole("secretary").map(item => item.href)).not.toContain(
			"/secretary/enb-access"
		)
	})
})

describe("ENP navigation", () => {
	it("shows Available Documents only to ENPs and keeps Appointments", () => {
		expect(getNavItemsByRole("enp")).toContainEqual(
			expect.objectContaining({ href: "/appointments", label: "Appointments" })
		)
		expect(getNavItemsByRole("enp")).toContainEqual(
			expect.objectContaining({ href: "/available-documents", label: "Available Documents" })
		)
		expect(getNavItemsByRole("attorney_enp")).toContainEqual(
			expect.objectContaining({ href: "/available-documents", label: "Available Documents" })
		)
		for (const role of ["client", "admin", "super_admin", "secretary"] as const) {
			expect(getNavItemsByRole(role)).not.toContainEqual(
				expect.objectContaining({ href: "/available-documents" })
			)
		}
	})
})

describe("Operations Admin navigation (T-008 §4)", () => {
	it("shows exactly the five allowed areas", () => {
		expect(getNavItemsByRole("operations_admin").map(item => [item.label, item.href])).toEqual([
			["QChat", "/admin/messages"],
			["Commission Certificates", "/admin/commission-certificates"],
			["Users & Roles", "/admin/users"],
			["Waive Requests", "/admin/postpaid-statements"],
			["Professionals", "/admin/professionals"],
		])
	})
})

describe("admin navigation", () => {
	it("does not expose the removed support tickets and sales inquiries pages", () => {
		const hrefs = getNavItemsByRole("super_admin").map(item => item.href)
		expect(hrefs).not.toContain("/admin/ticket-analytics")
		expect(hrefs).not.toContain("/admin/tickets")
		expect(hrefs).not.toContain("/admin/sales-leads")
	})

	it("shows ENP notarial books only to super admins", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/enp-notarial-books", label: "ENP Notarial Books" })
		)
		expect(getNavItemsByRole("admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/enp-notarial-books" })
		)
	})

	it("shows DocOnChain backfill only to super admins", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({
				href: "/admin/notarized-document-backfill",
				label: "DocOnChain Backfill",
			})
		)
		expect(getNavItemsByRole("admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/notarized-document-backfill" })
		)
	})

	it("shows Submit SCP Date only to super admins", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/submit-scp-date", label: "Submit SCP Date" })
		)
		expect(getNavItemsByRole("admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/submit-scp-date" })
		)
	})

	it("shows notarization logs only to super admins", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/notarization-logs", label: "Notarization Logs" })
		)
		expect(getNavItemsByRole("admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/notarization-logs" })
		)
	})

	it("shows Users & Roles to platform admins only", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/users", label: "Users & Roles" })
		)
		expect(getNavItemsByRole("admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/users", label: "Users & Roles" })
		)
		expect(getNavItemsByRole("sub_org_admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/users" })
		)
	})

	it("keeps firm operations pages for sub-org admins", () => {
		const hrefs = getNavItemsByRole("sub_org_admin").map(item => item.href)
		expect(hrefs).toEqual(
			expect.arrayContaining([
				"/admin",
				"/admin/messages",
				"/admin/enterprises",
				"/admin/secretaries",
				"/admin/secretary-logs",
				"/admin/branding",
				"/admin/clients",
				"/admin/bookings",
				"/admin/billing-accounts",
				"/admin/intake",
				"/admin/payments",
				"/admin/tokens",
			])
		)
		expect(hrefs).not.toContain("/admin/users")
	})

	it("shows Bookings to enterprise admins only (T-014)", () => {
		expect(getNavItemsByRole("sub_org_admin").map(item => item.href)).toContain("/admin/bookings")
		for (const role of ["admin", "super_admin", "operations_admin", "enp", "client"] as const) {
			expect(getNavItemsByRole(role).map(item => item.href)).not.toContain("/admin/bookings")
		}
	})
})

describe("client navigation", () => {
	it("does not put Notarial Request in the client sidebar; it lives on Transactions", () => {
		expect(clientNavItems.map(item => item.href)).not.toContain("/notarial-request")
		expect(getNavItemsByRole("client").map(item => item.href)).not.toContain("/notarial-request")
		expect(enpNavItems.map(item => item.href)).toContain("/notarial-request")
	})
})

describe("ENP sidebar sections", () => {
	const enpHrefs = new Set(enpNavItems.map(item => item.href as string))

	it("groups ENP items by role without renaming or changing routes", () => {
		expect(enpNavSections.map(s => [s.label, s.caption])).toEqual([
			["Overview", undefined],
			["Notary work", "Documents you notarize for clients"],
			["My documents", "Documents you want notarized yourself"],
			["Account & tools", undefined],
		])
		const byId = Object.fromEntries(enpNavSections.map(s => [s.id, s.hrefs]))
		expect(byId["notary-work"]).toEqual(
			expect.arrayContaining([
				"/appointments",
				"/available-documents",
				"/recordings",
				"/registry",
				"/templates",
			])
		)
		expect(byId["my-documents"]).toEqual(["/transactions", "/batch-notarization", "/notarized"])
		expect(enpNavItems.map(item => item.label)).toEqual([
			"Dashboard",
			"Appointments",
			"Available Documents",
			"Transactions",
			"Batch Upload",
			"Notarized",
			"Recordings",
			"Notarial Book (ENB)",
			"Templates",
			"QChat",
			"Billing accounts",
			"Notarial Request",
		])
	})

	it("places every ENP nav item in exactly one section, with helper text", () => {
		const placed = enpNavSections.flatMap(s => s.hrefs).filter(href => enpHrefs.has(href))
		expect([...placed].sort()).toEqual([...enpHrefs].sort())
		expect(new Set(placed).size).toBe(placed.length)
		for (const href of enpHrefs) expect(enpNavHelpTextByHref[href]).toBeTruthy()
	})

	it("drops notarial book tools from the lawyer sections only", () => {
		const lawyerHrefs = lawyerNavSections.flatMap(s => s.hrefs)
		expect(lawyerHrefs).not.toContain("/registry")
		expect(lawyerHrefs).toContain("/notarized")
		expect(enpNavSections.flatMap(s => s.hrefs)).toContain("/registry")
	})
})
