import { describe, expect, it } from "vitest"

import { getNavItemsByRole, isNavItemActive } from "./nav-config"

describe("isNavItemActive", () => {
	it("does not mark exact-match nav items active on child routes", () => {
		expect(isNavItemActive("/secretary/requests", "/secretary", "exact")).toBe(false)
	})

	it("keeps prefix matching for nav sections with nested pages", () => {
		expect(isNavItemActive("/secretary/requests/detail-1", "/secretary/requests")).toBe(true)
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

describe("admin navigation", () => {
	it("does not expose the removed ticket analytics page", () => {
		expect(getNavItemsByRole("super_admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/ticket-analytics" })
		)
	})

	it("shows ENP notarial books only to super admins", () => {
		expect(getNavItemsByRole("super_admin")).toContainEqual(
			expect.objectContaining({ href: "/admin/enp-notarial-books", label: "ENP Notarial Books" })
		)
		expect(getNavItemsByRole("admin")).not.toContainEqual(
			expect.objectContaining({ href: "/admin/enp-notarial-books" })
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
})
