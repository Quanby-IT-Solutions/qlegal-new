import { describe, expect, it } from "vitest"

import {
	legacyPortalRedirect,
	legacyPortalRedirectHref,
	portalRedirectRules,
} from "./portal-route-redirects"

describe("legacy portal routes", () => {
	it("maps each sidebar label onto its new path", () => {
		expect(legacyPortalRedirect("/book-appointments")).toBe("/transactions")
		expect(legacyPortalRedirect("/legal-templates")).toBe("/templates")
		expect(legacyPortalRedirect("/signed")).toBe("/notarized")
		expect(legacyPortalRedirect("/messages")).toBe("/qchat")
	})

	it("builds the page redirect from a search-param object", () => {
		expect(
			legacyPortalRedirectHref("/messages", { with: "user-1", support: "sales" })
		).toBe("/qchat?with=user-1&support=sales")
		expect(legacyPortalRedirectHref("/signed", { id: ["a", "b"] })).toBe("/notarized?id=a&id=b")
	})

	it("keeps query strings and nested segments", () => {
		expect(
			legacyPortalRedirect("/book-appointments", "service=notarization&view=uploads")
		).toBe("/transactions?service=notarization&view=uploads")
		expect(legacyPortalRedirect("/messages", "?with=user-1&support=sales")).toBe(
			"/qchat?with=user-1&support=sales"
		)
		expect(legacyPortalRedirect("/signed/doc-1")).toBe("/notarized/doc-1")
		expect(legacyPortalRedirect("/legal-templates/")).toBe("/templates")
	})

	it("leaves staff inboxes and unrelated routes alone", () => {
		expect(legacyPortalRedirect("/admin/messages")).toBeNull()
		expect(legacyPortalRedirect("/secretary/messages")).toBeNull()
		expect(legacyPortalRedirect("/appointments/apt-1")).toBeNull()
		expect(legacyPortalRedirect("/transactions")).toBeNull()
	})

	it("publishes a permanent redirect for the path and any nested segment", () => {
		const rules = portalRedirectRules()
		expect(rules).toEqual(
			expect.arrayContaining([
				{ source: "/book-appointments", destination: "/transactions", permanent: true },
				{
					source: "/book-appointments/:path*",
					destination: "/transactions/:path*",
					permanent: true,
				},
				{ source: "/messages", destination: "/qchat", permanent: true },
				{ source: "/messages/:path*", destination: "/qchat/:path*", permanent: true },
			])
		)
		expect(rules.every(rule => rule.permanent)).toBe(true)
		expect(rules.some(rule => rule.source.startsWith("/admin"))).toBe(false)
	})
})
