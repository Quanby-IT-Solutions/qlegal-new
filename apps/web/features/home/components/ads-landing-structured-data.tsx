import { env } from "@/env"

const pageData = {
	"/online-notarization-philippines": {
		name: "Online Notarization in the Philippines",
		description:
			"Secure online notarization workflows in the Philippines with identity verification, signing, and sealed records.",
		serviceType: "Online notarization",
		audience: "Individuals",
	},
	"/business-electronic-notarization": {
		name: "Electronic Notarization for Philippine Businesses",
		description:
			"Electronic notarization workflows for business teams with identity checks, signing, records, and compliance visibility.",
		serviceType: "Enterprise electronic notarization",
		audience: "Businesses",
	},
} as const

export function AdsLandingStructuredData({ path }: { path: keyof typeof pageData }) {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	const page = pageData[path]
	const jsonLd = {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "BreadcrumbList",
				"itemListElement": [
					{ "@type": "ListItem", "position": 1, "name": "Home", "item": `${base}/` },
					{ "@type": "ListItem", "position": 2, "name": page.name, "item": `${base}${path}` },
				],
			},
			{
				"@type": "Service",
				"@id": `${base}${path}#service`,
				"name": page.name,
				"description": page.description,
				"serviceType": page.serviceType,
				"provider": { "@id": `${base}/#organization` },
				"areaServed": { "@type": "Country", "name": "Philippines" },
				"audience": { "@type": "Audience", "audienceType": page.audience },
			},
		],
	}

	return (
		<script
			type="application/ld+json"
			suppressHydrationWarning
			dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
		/>
	)
}
