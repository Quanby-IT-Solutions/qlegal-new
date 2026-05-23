import { Suspense } from "react"

import { AuthPageClient } from "@/features/auth/components/auth-page-client"

export default function RegisterPage() {
	return (
		<section className="flex flex-1 flex-col items-center justify-center">
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AuthPageClient mode="register" />
			</Suspense>
		</section>
	)
}
