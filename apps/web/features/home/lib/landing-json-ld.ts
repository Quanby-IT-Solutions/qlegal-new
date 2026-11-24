import { brand } from "@/core/brand/brand"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

type JsonLdGraphNode = Record<string, unknown>

/**
 * Other names this organization answers to, for entity resolution.
 *
 * Public names only. "Quanby Legal" is not a public alias on this site.
 */
function brandAlternateNames(): string[] {
	const names = [brand.shortName, brand.accreditedFacility]
	return [...new Set(names)].filter(name => name !== LANDING_BRAND.name && name !== brand.operator)
}

function normalizeBaseUrl(baseUrl: string) {
	return baseUrl.replace(/\/$/, "")
}

export function buildLandingJsonLd(baseUrl: string) {
	const base = normalizeBaseUrl(baseUrl)
	const description =
		"Supreme Court-aligned electronic notarization for individuals, businesses, and Electronic Notaries Public in the Philippines."

	const organization: JsonLdGraphNode = {
		"@type": "Organization",
		"@id": `${base}/#organization`,
		"name": LANDING_BRAND.name,
		"alternateName": brandAlternateNames(),
		"url": `${base}/`,
		"logo": {
			"@type": "ImageObject",
			"url": `${base}${LANDING_BRAND.markSrc}`,
		},
		"email": "inquiries@notario.ph",
		"contactPoint": [
			{
				"@type": "ContactPoint",
				"contactType": "sales",
				"email": "inquiries@notario.ph",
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
				"name": LANDING_BRAND.name,
				description,
				"inLanguage": "en-PH",
				"publisher": { "@id": `${base}/#organization` },
			},
			{
				"@type": "WebPage",
				"@id": `${base}/#webpage`,
				"url": `${base}/`,
				"name": `Online Electronic Notarization in the Philippines | ${brand.name}`,
				description,
				"isPartOf": { "@id": `${base}/#website` },
				"about": { "@id": `${base}/#electronic-notarization-service` },
				"primaryImageOfPage": {
					"@type": "ImageObject",
					"url": `${base}${LANDING_BRAND.markSrc}`,
				},
				"inLanguage": "en-PH",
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
				"areaServed": {
					"@type": "Country",
					"name": "Philippines",
				},
				"audience": [
					{ "@type": "Audience", "audienceType": "Individuals" },
					{ "@type": "Audience", "audienceType": "Businesses" },
					{ "@type": "Audience", "audienceType": "Electronic Notaries Public" },
				],
				"hasOfferCatalog": {
					"@type": "OfferCatalog",
					"name": `${brand.shortName} electronic notarization workflows`,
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
