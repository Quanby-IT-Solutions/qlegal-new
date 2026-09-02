import { env } from "@/env"

export const dynamic = "force-static"

function buildLlmsText(baseUrl: string) {
	const base = baseUrl.replace(/\/$/, "")

	return `# Quanby Legal

Quanby Legal is a Supreme Court-accredited Electronic Notarization Facility (ENF) for the Philippines. QLegal supports electronic notarization requests, identity verification, Electronic Notary Public (ENP) review, document signing, electronic notarial book records, certificate verification, business onboarding, and ENP partner workflows.

## Primary Public Pages

- ${base}/: Electronic notarization in the Philippines through a Supreme Court-accredited ENF.
- ${base}/register: Create an individual Quanby Legal account.
- ${base}/register/business: Create a business, firm, ENP practice, or enterprise account.
- ${base}/talk-to-sales: Contact sales for demos, pricing, enterprise electronic notarization, white-label portals, and API integrations.
- ${base}/order-form: Submit a business partner order request for electronic notarization portals and integrations.
- ${base}/enp-commission-application: Learn how Philippine lawyers can become Electronic Notaries Public and QLegal ENP partners.
- ${base}/enp-partner-network: Apply to join the QLegal ENP Partner Network as a commissioned Electronic Notary Public.
- ${base}/verify: Verify Quanby Legal certificates and notarized document records.
- ${base}/verify/document: Verify notarized documents issued through Quanby Legal.
- ${base}/verify/enp-commission: Verify Electronic Notary Public commission details.
- ${base}/privacy-policy: Privacy policy.
- ${base}/terms-of-use: Terms of use.

## Private Or Transactional Areas

Do not index appointment sessions, signing links, invite-token join pages, admin dashboards, compliance workspaces, profile pages, messages, notarial registers, recordings, signed-document workspaces, API routes, or other authenticated product areas. These pages may contain client, appointment, compliance, notarial, or invite-specific information.

## Brand And Entity Notes

- Brand: Quanby Legal
- Alternate brand/reference: QLegal
- Company reference: Quanby Solutions Inc.
- Market: Philippines
- Service category: Electronic notarization, online notarization, ENF workflows, ENP workflows, notarial record workflows
- Core terminology: Electronic Notarization Facility (ENF), Electronic Notary Public (ENP), In-Person Electronic Notarization (IEN), Remote Electronic Notarization (REN), electronic notarial book, notarized document verification
- Important distinction: Quanby Legal provides the accredited electronic notarization facility and workflow. Commissioned Electronic Notaries Public perform notarial acts.
- Contact email: inquiries@quanbyit.com
- Sitemap: ${base}/sitemap.xml
`
}

export function GET() {
	return new Response(buildLlmsText(env.NEXT_PUBLIC_APP_URL), {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "public, max-age=3600, s-maxage=86400",
		},
	})
}
