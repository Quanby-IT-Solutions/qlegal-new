import { describe, expect, it } from "vitest"

import { buildLandingJsonLd } from "@/features/home/lib/landing-json-ld"

describe("buildLandingJsonLd", () => {
	it("describes the NotarioPH website and electronic notarization service", () => {
		const graph = buildLandingJsonLd("https://notarioph.example")

		expect(graph).toEqual(
			expect.objectContaining({
				"@context": "https://schema.org",
				"@graph": expect.arrayContaining([
					expect.objectContaining({
						"@type": "WebSite",
						"@id": "https://notarioph.example/#website",
						"url": "https://notarioph.example/",
						"name": "NotarioPH by QLegal",
						"inLanguage": "en-PH",
					}),
					expect.objectContaining({
						"@type": "WebPage",
						"@id": "https://notarioph.example/#webpage",
						"url": "https://notarioph.example/",
					}),
					expect.objectContaining({
						"@type": "Organization",
						"@id": "https://notarioph.example/#organization",
						"name": "NotarioPH by QLegal",
					}),
					expect.objectContaining({
						"@type": "Service",
						"@id": "https://notarioph.example/#electronic-notarization-service",
						"name": "Electronic notarization in the Philippines",
						"provider": { "@id": "https://notarioph.example/#organization" },
						"areaServed": { "@type": "Country", "name": "Philippines" },
					}),
				]),
			})
		)
	})
})
