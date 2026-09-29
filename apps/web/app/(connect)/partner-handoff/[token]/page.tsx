import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { PartnerHandoff } from "@/features/partner-connect/components/partner-handoff"

export const metadata: Metadata = {
	title: "Notarize a document",
	robots: { index: false, follow: false },
}

export default async function PartnerHandoffPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params

	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated") {
		redirect(`/login?redirect=${encodeURIComponent(`/partner-handoff/${token}`)}`)
	}

	const content = (
		<main className="flex min-h-dvh items-center justify-center p-4">
			<PartnerHandoff token={token} />
		</main>
	)

	return auth.kind === "recoverable" ? (
		<SessionRecoveryShell>{content}</SessionRecoveryShell>
	) : (
		content
	)
}
