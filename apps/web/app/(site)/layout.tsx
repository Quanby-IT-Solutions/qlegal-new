import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"
import { EnpCommissionExpiryNotice } from "@/features/dashboard/components/enp-commission-expiry-notice"
import { GovernmentIdExpiryNotice } from "@/features/dashboard/components/government-id-expiry-notice"
import { SiteRealtimeClient } from "@/features/realtime/components/site-realtime-client"

export default async function SiteLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/")
	}

	// Enforce MFA for every login session (backend guard will also block API calls).
	if (auth.kind === "authenticated") {
		const mfa = await loadEmailMfaStatus()
		if (mfa && mfa.mfaVerified === false) {
			redirect("/mfa")
		}
	}

	const shell = (
		<>
			<GovernmentIdExpiryNotice />
			<EnpCommissionExpiryNotice />
			<SiteNavServer>{children}</SiteNavServer>
			<SiteRealtimeClient />
		</>
	)

	if (auth.kind === "recoverable") {
		return (
			<div className="flex min-h-screen flex-col">
				<SessionRecoveryShell>{shell}</SessionRecoveryShell>
			</div>
		)
	}

	return <div className="flex min-h-screen flex-col">{shell}</div>
}
