import { Suspense } from "react"

import { AuthPageClient } from "@/features/auth/components/auth-page-client"

export default function RegisterPage() {
	return (
		<Suspense fallback={<p className="text-muted-foreground text-sm text-center p-8">Loading…</p>}>
			<AuthPageClient mode="register" />
		</Suspense>
	)
}
