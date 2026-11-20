import { Suspense } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { Spinner } from "@/core/components/ui/spinner"
import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { IenEnpQsignSigningPage } from "@/features/qsign-signing/components/ien-enp-qsign-signing-page"

export const metadata: Metadata = {
	title: "Sign and seal IEN document",
	robots: { index: false, follow: false },
}

export default async function IenSessionQsignSignPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	const query = await searchParams
	const params = new URLSearchParams()
	for (const [key, value] of Object.entries(query)) {
		if (typeof value === "string" && value.trim()) params.set(key, value)
		else if (Array.isArray(value) && value[0]) params.set(key, value[0])
	}
	const nextPath = `/ien-session/sign${params.size > 0 ? `?${params.toString()}` : ""}`
	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated") {
		redirect(`/login?redirect=${encodeURIComponent(nextPath)}`)
	}

	const content = (
		<Suspense
			fallback={
				<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
					<Spinner />
					Loading…
				</div>
			}
		>
			<IenEnpQsignSigningPage />
		</Suspense>
	)
	return auth.kind === "recoverable" ? (
		<SessionRecoveryShell>{content}</SessionRecoveryShell>
	) : (
		content
	)
}
