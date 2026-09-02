import { describe, expect, it } from "vitest"

import { GET } from "./route"

describe("llms.txt", () => {
	it("publishes GEO guidance for public and private areas", async () => {
		const response = GET()
		const text = await response.text()

		expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8")
		expect(text).toContain("# Quanby Legal")
		expect(text).toContain("http://localhost:3001/sitemap.xml")
		expect(text).toContain("Do not index appointment sessions")
		expect(text).toContain("Electronic notarization")
		expect(text).toContain("Supreme Court-accredited Electronic Notarization Facility")
		expect(text).toContain("Commissioned Electronic Notaries Public perform notarial acts")
	})
})
