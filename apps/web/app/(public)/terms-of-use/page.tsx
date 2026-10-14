import type { Metadata, Route } from "next"

import { brand } from "@/core/brand/brand"
import { LegalPolicyPage } from "@/features/legal/components/legal-policy-page"
import { TERMS_OF_USE } from "@/features/legal/lib/terms-of-use-content"

export const metadata: Metadata = {
	title: "Terms of Use",
	description: `${brand.name} General Terms of Use governing access to and use of the electronic notarization platform.`,
	alternates: { canonical: "/terms-of-use" },
}

export default function TermsOfUsePage() {
	return (
		<LegalPolicyPage
			document={TERMS_OF_USE}
			relatedHref={"/privacy-policy" as Route}
			relatedLabel="Privacy Policy"
			supportEmail="support@notario.ph"
			dpoEmail="dpo@notario.ph"
			compactHeading
		/>
	)
}
