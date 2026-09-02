import { buildLandingJsonLd } from "@/features/home/lib/landing-json-ld"
import { env } from "@/env"

export function LandingStructuredData() {
	return (
		<script
			type="application/ld+json"
			dangerouslySetInnerHTML={{
				__html: JSON.stringify(buildLandingJsonLd(env.NEXT_PUBLIC_APP_URL)),
			}}
		/>
	)
}
