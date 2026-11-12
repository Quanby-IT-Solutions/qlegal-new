import { describe, expect, it } from "vitest"

import sitemap from "./sitemap"

describe("public sitemap", () => {
	it("lists only indexable public discovery pages", () => {
		const urls = sitemap().map(entry => entry.url)

		expect(urls).toContain("http://localhost:3001/")
		expect(urls).toContain("http://localhost:3001/online-notarization-philippines")
		expect(urls).toContain("http://localhost:3001/business-electronic-notarization")
		expect(urls).toContain("http://localhost:3001/talk-to-sales")
		expect(urls).toContain("http://localhost:3001/privacy-policy")
		expect(urls).toContain("http://localhost:3001/terms-of-use")
		expect(urls).not.toContain("http://localhost:3001/transactions")
		expect(urls).not.toContain("http://localhost:3001/login")
		expect(urls).not.toContain("http://localhost:3001/register?type=enterprise")
	})
})
