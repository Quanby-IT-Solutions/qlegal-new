import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { DmsLinkConsent } from "@/features/partner-connect/components/dms-link-consent"

export const metadata: Metadata = {
	title: "Connect your DMS account",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
}

export default async function DmsConnectPage({
	params,
}: {
	params: Promise<{ requestId: string }>
}) {
	const { requestId } = await params
	if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId)) notFound()
	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated")
		redirect(`/login?redirect=${encodeURIComponent(`/connect/dms/${requestId}`)}`)
	const content = (
		<main className="flex min-h-dvh items-center justify-center p-4">
			<DmsLinkConsent requestId={requestId} />
		</main>
	)
	return auth.kind === "recoverable" ? (
		<SessionRecoveryShell>{content}</SessionRecoveryShell>
	) : (
		content
	)
}
