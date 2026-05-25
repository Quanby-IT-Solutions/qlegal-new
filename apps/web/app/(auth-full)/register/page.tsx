import { Suspense } from "react"

import { AuthPageClient } from "@/features/auth/components/auth-page-client"

export default function RegisterPage() {
	return (
		<Suspense fallback={<p className="text-muted-foreground p-8 text-center text-sm">Loading…</p>}>
			<AuthPageClient mode="register" />
		</Suspense>
	)
}
