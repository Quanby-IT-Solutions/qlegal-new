import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { TermsAcceptanceModal } from "@/features/auth/components/terms-acceptance-modal"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { SiteChrome } from "@/features/navigation/components/site-chrome"
import { SiteNavServer } from "@/features/navigation/components/site-nav-server"

export default async function SiteLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/")
	}

	/**
	 * Run MFA + slim bootstrap in parallel. Terms derive from the same
	 * cached `/profile/bootstrap` so we do not waterfall `/profile/me`
	 * on every protected navigation.
	 */
	const [mfa, bootstrap] = await Promise.all([
		auth.kind === "authenticated" ? loadEmailMfaStatus() : Promise.resolve(null),
		auth.kind === "authenticated" ? loadSessionBootstrap() : Promise.resolve(null),
	])

	if (auth.kind === "authenticated" && mfa?.mfaVerified === false) {
		redirect("/mfa")
	}

	const needsTermsAcceptance =
		auth.kind === "authenticated"
			? bootstrap
				? Boolean(!bootstrap.termsAcceptedAt)
				: false
			: false

	const shell = (
		<SiteChrome>
			<SiteNavServer>{children}</SiteNavServer>
			{needsTermsAcceptance && <TermsAcceptanceModal />}
		</SiteChrome>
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
