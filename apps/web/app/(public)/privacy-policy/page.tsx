import type { Metadata, Route } from "next"

import { brand } from "@/core/brand/brand"
import { LegalPolicyPage } from "@/features/legal/components/legal-policy-page"
import { PRIVACY_POLICY } from "@/features/legal/lib/privacy-policy-content"

export const metadata: Metadata = {
	title: "Privacy Policy",
	description: `${brand.name} Privacy Policy and Data Processing Addendum for personal information processed through the platform.`,
	alternates: { canonical: "/privacy-policy" },
}

export default function PrivacyPolicyPage() {
	return (
		<LegalPolicyPage
			document={PRIVACY_POLICY}
			relatedHref={"/terms-of-use" as Route}
			relatedLabel="Terms of Use"
			supportEmail="support@notario.ph"
			dpoEmail="dpo@notario.ph"
			compactHeading
		/>
	)
}
