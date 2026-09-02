import { describe, expect, it } from "vitest"

import { buildLandingJsonLd } from "@/features/home/lib/landing-json-ld"

describe("buildLandingJsonLd", () => {
	it("describes the public website and electronic notarization service", () => {
		const graph = buildLandingJsonLd("https://quanbylegal.com")

		expect(graph).toEqual(
			expect.objectContaining({
				"@context": "https://schema.org",
				"@graph": expect.arrayContaining([
					expect.objectContaining({
						"@type": "WebSite",
						"@id": "https://quanbylegal.com/#website",
						"url": "https://quanbylegal.com/",
						"name": "Quanby Legal",
						"inLanguage": "en-PH",
					}),
					expect.objectContaining({
						"@type": "Service",
						"@id": "https://quanbylegal.com/#electronic-notarization-service",
						"name": "Electronic notarization in the Philippines",
						"provider": { "@id": "https://quanbylegal.com/#organization" },
						"areaServed": {
							"@type": "Country",
							"name": "Philippines",
						},
						"serviceType": "Electronic notarization",
					}),
				]),
			})
		)
	})
})
