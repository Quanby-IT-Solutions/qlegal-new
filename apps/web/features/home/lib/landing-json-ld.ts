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
		"contactPoint": [
			{
				"@type": "ContactPoint",
				"contactType": "sales",
				"email": "inquiries@quanbyit.com",
				"areaServed": "PH",
				"availableLanguage": ["en", "fil"],
			},
		],
		"knowsAbout": [
			"Electronic notarization",
			"Electronic Notarial Facility",
			"Electronic Notary Public",
			"Identity verification",
			"Digital legal document workflows",
		],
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
				"hasOfferCatalog": {
					"@type": "OfferCatalog",
					"name": "QLegal electronic notarization workflows",
					"itemListElement": [
						{
							"@type": "Offer",
							"itemOffered": {
								"@type": "Service",
								"name": "Online notarization for individuals",
								"serviceType": "Online notarization",
								"url": `${base}/online-notarization-philippines`,
							},
						},
						{
							"@type": "Offer",
							"itemOffered": {
								"@type": "Service",
								"name": "Business electronic notarization",
								"serviceType": "Enterprise electronic notarization",
								"url": `${base}/business-electronic-notarization`,
							},
						},
						{
							"@type": "Offer",
							"itemOffered": {
								"@type": "Service",
								"name": "Electronic Notary Public platform",
								"serviceType": "ENP commissioning and platform workflow",
								"url": `${base}/enp-commission-application`,
							},
						},
					],
				},
			},
		],
	}
}
