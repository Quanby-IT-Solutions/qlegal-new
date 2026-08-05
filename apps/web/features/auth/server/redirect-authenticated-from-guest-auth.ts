import "server-only"

import { redirect } from "next/navigation"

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

	const mfa = await loadEmailMfaStatus()
	// Fail closed: Better Auth cookie without confirmed MFA → `/mfa`, not the app/landing.
	if (mfa?.mfaVerified !== true) {
		redirect("/mfa")
	}

	const profile = await loadDashboardProfile()
	if (profile && shouldRedirectToOnboarding(profile)) {
		redirect("/onboarding")
	}

	redirect(homeHrefForRole(profile?.role))
}
