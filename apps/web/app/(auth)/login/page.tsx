import { Suspense } from "react"

import { AuthPageClient } from "@/features/auth/components/auth-page-client"

export default function LoginPage() {
	return (
		<section className="flex flex-1 flex-col items-center justify-center">
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AuthPageClient mode="login" />
			</Suspense>
		</section>
	)
}
