import { describe, expect, it } from "vitest"

import sitemap from "./sitemap"

describe("public sitemap", () => {
	it("lists only indexable public discovery pages", () => {
		const urls = sitemap().map(entry => entry.url)

		expect(urls).toContain("http://localhost:3201/")
		expect(urls).toContain("http://localhost:3201/online-notarization-philippines")
		expect(urls).toContain("http://localhost:3201/business-electronic-notarization")
		expect(urls).toContain("http://localhost:3201/talk-to-sales")
		expect(urls).toContain("http://localhost:3201/privacy-policy")
		expect(urls).toContain("http://localhost:3201/terms-of-use")
		expect(urls).not.toContain("http://localhost:3201/login")
		expect(urls).not.toContain("http://localhost:3201/register?type=enterprise")
	})
})
