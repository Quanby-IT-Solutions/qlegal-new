import type { Metadata, Route } from "next"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { BootstrapUnavailable } from "@/features/auth/components/bootstrap-unavailable"
import { TermsAcceptanceModal } from "@/features/auth/components/terms-acceptance-modal"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import {
	POST_LOGIN_REDIRECT_COOKIE,
	sanitizePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"
import { needsPlatformEntryModal } from "@/features/auth/lib/terms-platform-entry-gate"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Before you enter the platform",
}

/**
 * Terms & Conditions / DPA acceptance and identity verification, on its own
 * route in `(auth-step)` — the group that renders without site navigation so an
 * in-flight auth step cannot be clicked past.
 *
 * It lives here rather than as an overlay inside `(site)` because a modal drawn
 * over the app still ships the app: the sidebar and every page's server data
 * land in the RSC payload, and deleting the dialog node in devtools reveals
 * them. `(site)` now redirects here instead, so no gated page segment ever
 * renders. `PlatformEntryGuard` enforces the same rule on the API.
 */
export default async function PlatformEntryPage() {
	const bootstrap = await loadSessionBootstrap()

	// Fail closed: a timeout must not be a way past the gate.
	if (!bootstrap) {
		return <BootstrapUnavailable message="Loading your platform entry requirements…" />
	}

	// Satisfied (including right after accepting, via `router.refresh()`).
	if (!needsPlatformEntryModal(bootstrap)) {
		const returnPath = sanitizePostLoginRedirect(
			(await cookies()).get(POST_LOGIN_REDIRECT_COOKIE)?.value
		)
		redirect((returnPath ?? homeHrefForRole(bootstrap.role)) as Route)
	}

	return (
		<TermsAcceptanceModal
			initialTermsAcceptedAt={bootstrap.termsAcceptedAt}
			initialIdentityStatus={bootstrap.identityStatus}
			role={bootstrap.role}
		/>
	)
}
