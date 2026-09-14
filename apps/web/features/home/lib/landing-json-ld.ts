import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

type JsonLdGraphNode = Record<string, unknown>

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
		"alternateName": ["Notario PH", "Quanby Legal", "QLegal"],
		"url": `${base}/`,
		"logo": {
			"@type": "ImageObject",
			"url": `${base}/notarioph-primary-logo.png`,
		},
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
				"name": LANDING_BRAND.name,
				"description": description,
				"inLanguage": "en-PH",
				"publisher": { "@id": `${base}/#organization` },
			},
			{
				"@type": "WebPage",
				"@id": `${base}/#webpage`,
				"url": `${base}/`,
				"name": "Online Electronic Notarization in the Philippines | NotarioPH by QLegal",
				"description": description,
				"isPartOf": { "@id": `${base}/#website` },
				"about": { "@id": `${base}/#electronic-notarization-service` },
				"primaryImageOfPage": {
					"@type": "ImageObject",
					"url": `${base}/notarioph-primary-logo.png`,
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
			},
		],
	}
}
