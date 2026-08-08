import type { Metadata } from "next"
import { Suspense } from "react"

import { OAuthErrorClient } from "@/features/auth/components/oauth-error-client"

export const metadata: Metadata = {
	title: "Sign-in issue",
}

export default function OAuthErrorPage() {
	return (
		<Suspense fallback={null}>
			<OAuthErrorClient />
		</Suspense>
	)
}
