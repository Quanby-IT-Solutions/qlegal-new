import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { PartnerConnectConsent } from "@/features/partner-connect/components/partner-connect-consent"

export const metadata: Metadata = {
	title: "Connect an app",
	robots: { index: false, follow: false },
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | null {
	const raw = Array.isArray(value) ? value[0] : value
	const trimmed = raw?.trim()
	return trimmed ? trimmed : null
}

export default async function ConnectPage({ searchParams }: { searchParams: SearchParams }) {
	const params = await searchParams
	const clientId = first(params.client_id)
	const redirectUri = first(params.redirect_uri)
	const state = first(params.state)

	const auth = await resolveProtectedSession()
	if (auth.kind === "unauthenticated") {
		const query = new URLSearchParams()
		if (clientId) query.set("client_id", clientId)
		if (redirectUri) query.set("redirect_uri", redirectUri)
		if (state) query.set("state", state)
		redirect(`/login?redirect=${encodeURIComponent(`/connect?${query.toString()}`)}`)
	}

	const consent = (
		<main className="flex min-h-dvh items-center justify-center p-4">
			<PartnerConnectConsent clientId={clientId} redirectUri={redirectUri} state={state} />
		</main>
	)

	return auth.kind === "recoverable" ? (
		<SessionRecoveryShell>{consent}</SessionRecoveryShell>
	) : (
		consent
	)
}
