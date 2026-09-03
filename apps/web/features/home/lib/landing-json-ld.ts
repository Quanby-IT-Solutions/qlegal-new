type JsonLdGraphNode = Record<string, unknown>

function normalizeBaseUrl(baseUrl: string) {
	return baseUrl.replace(/\/$/, "")
}

export function buildLandingJsonLd(baseUrl: string) {
	const base = normalizeBaseUrl(baseUrl)

	const organization: JsonLdGraphNode = {
		"@type": "Organization",
		"@id": `${base}/#organization`,
		"name": "Quanby Legal",
		"alternateName": ["QLegal", "Quanby Solutions Inc."],
		"url": `${base}/`,
		"logo": `${base}/LOGO.png`,
		"email": "inquiries@quanbyit.com",
		"sameAs": [
			"https://www.facebook.com/profile.php?id=61575593270836",
			"https://www.facebook.com/quanbysolutionsinc",
			"https://www.linkedin.com/company/qbsolinc/",
			"https://www.youtube.com/@QuanbySolutions",
		],
	}

	return {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "WebSite",
				"@id": `${base}/#website`,
				"url": `${base}/`,
				"name": "Quanby Legal",
				"description":
					"Supreme Court-aligned electronic notarization for individuals, businesses, and Electronic Notaries Public in the Philippines.",
				"inLanguage": "en-PH",
				"publisher": { "@id": `${base}/#organization` },
			},
			organization,
			{
				"@type": "Service",
				"@id": `${base}/#electronic-notarization-service`,
				"name": "Electronic notarization in the Philippines",
				"description":
					"Online notarization workflows with identity verification, document signing, secured records, and notarial register support.",
				"serviceType": "Electronic notarization",
				"provider": { "@id": `${base}/#organization` },
				"areaServed": "PH",
				"audience": [
					{ "@type": "Audience", "audienceType": "Individuals" },
					{ "@type": "Audience", "audienceType": "Businesses" },
					{ "@type": "Audience", "audienceType": "Electronic Notaries Public" },
				],
			},
		],
	}
}
