import "server-only"

import { redirect } from "next/navigation"

import { EMAIL_MFA_TEMPORARILY_DISABLED } from "@repo/auth/mfa-gate"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

/**
 * Login/register are guest-only. If a session already exists, send the user into
 * the app (or MFA) so another sign-in cannot replace the active session.
 */
export async function redirectAuthenticatedFromGuestAuth(): Promise<void> {
	const auth = await resolveProtectedSession()
	if (auth.kind !== "authenticated") return

	if (!EMAIL_MFA_TEMPORARILY_DISABLED) {
		const mfa = await loadEmailMfaStatus()
		if (mfa?.mfaVerified === false) {
			redirect("/mfa")
		}
	}

	const profile = await loadDashboardProfile()
	if (profile && shouldRedirectToOnboarding(profile)) {
		redirect("/onboarding")
	}

	redirect(homeHrefForRole(profile?.role))
}
