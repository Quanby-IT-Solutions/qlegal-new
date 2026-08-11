import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { PhoneRequiredModal } from "@/features/auth/components/phone-required-modal"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { TermsAcceptanceModal } from "@/features/auth/components/terms-acceptance-modal"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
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
	 * Run MFA + profile gates in parallel. Terms/phone derive from the same
	 * cached `/profile/me` so we do not waterfall three identical Nest calls
	 * on every protected navigation.
	 */
	const [mfa, profile] = await Promise.all([
		auth.kind === "authenticated" ? loadEmailMfaStatus() : Promise.resolve(null),
		auth.kind === "authenticated" ? loadDashboardProfile() : Promise.resolve(null),
	])

	if (auth.kind === "authenticated" && mfa && mfa.mfaVerified === false) {
		redirect("/mfa")
	}

	const needsTermsAcceptance =
		auth.kind === "authenticated" ? (profile ? Boolean(!profile.termsAcceptedAt) : false) : false
	const needsPhone =
		auth.kind === "authenticated" && profile
			? (() => {
					const role = profile.role ?? ""
					if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
						return false
					}
					return !profile.phone?.trim()
				})()
			: false

	const shell = (
		<SiteChrome>
			<SiteNavServer>{children}</SiteNavServer>
			{needsTermsAcceptance && <TermsAcceptanceModal />}
			{!needsTermsAcceptance && needsPhone ? <PhoneRequiredModal /> : null}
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
