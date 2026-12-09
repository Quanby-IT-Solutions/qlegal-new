import type { Route } from "next"
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"

import type { UserProfile } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { flushPartnerReferral } from "@/features/partner-connect/lib/partner-referral"

import { homeHrefForRole, isAdminRole } from "./admin-role"
import { consumeGuestInviteAccountSwitch } from "./guest-invite-account-switch"
import {
	consumePostLoginRedirect,
	isProfileChatReturn,
	peekPostLoginRedirect,
	savePostLoginRedirect,
} from "./post-login-redirect"
import { prepareFreshAuthSignIn } from "./prepare-fresh-oauth-sign-in"
import { needsPlatformEntryModal } from "./terms-platform-entry-gate"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- NestedClient inference gap vs OpenAPI link
const rpc = orpcClient as any

interface NavigateAfterAuthOptions {
	documentReload?: boolean
}

function replaceRoute(
	router: AppRouterInstance,
	path: string,
	options?: NavigateAfterAuthOptions
): void {
	if (options?.documentReload && typeof window !== "undefined") {
		window.location.replace(path)
		return
	}
	router.replace(path as Route)
}

function safeAppPath(path: string | null): string | null {
	if (!path) return null
	if (!path.startsWith("/") || path.startsWith("//")) return null
	return path
}

/**
 * After sign-in, only a confirmed verified status skips `/mfa`. If status cannot
 * be read, route through `/mfa` so a transient API failure cannot bypass the challenge.
 * Do not consume the stored post-login redirect here; MFA success will use it.
 */
export async function navigateToMfa(
	router: AppRouterInstance,
	postAuthRedirectPath?: string | null,
	options?: NavigateAfterAuthOptions
): Promise<void> {
	let mfaVerified = false
	try {
		const mfa = (await rpc.emailMfa.status()) as { mfaVerified?: boolean }
		mfaVerified = mfa.mfaVerified === true
	} catch {
		// Unknown MFA status must not send the user past the verification screen.
	}
	if (mfaVerified) {
		await navigateAfterAuth(router, postAuthRedirectPath, options)
		return
	}
	// prepareFreshAuthSignIn() wipes the sessionStorage copy saved by the login/register
	// page, and /mfa cannot receive this in-memory path. Re-save it so MFA success
	// (navigateAfterAuth with no path) still returns to e.g. the booking upload flow.
	const pendingRedirect = safeAppPath(postAuthRedirectPath?.trim() ?? null)
	if (pendingRedirect) savePostLoginRedirect(pendingRedirect)
	replaceRoute(router, "/mfa", options)
}

/**
 * Returns true when the browser is still a guest (safe to sign in / sign up).
 * If a session already exists, navigates away and returns false so a second
 * login (e.g. another tab) cannot replace the active session.
 */
export async function ensureGuestAuthOrNavigate(
	router: AppRouterInstance,
	postAuthRedirectPath?: string | null,
	options?: NavigateAfterAuthOptions
): Promise<boolean> {
	const existing = await authClient.getSession()
	if (!existing.data?.user) return true

	/**
	 * The visitor asked to switch accounts for a meeting invite sent to another email. If the
	 * old session survived that sign-out, finish it here; bouncing back to the invite would
	 * only show the account-mismatch screen again.
	 */
	if (consumeGuestInviteAccountSwitch()) {
		await prepareFreshAuthSignIn()
		const after = await authClient.getSession()
		if (!after.data?.user) return true
	}

	try {
		const mfa = (await rpc.emailMfa.status()) as { mfaVerified?: boolean }
		if (mfa.mfaVerified === false) {
			await navigateToMfa(router, postAuthRedirectPath, options)
			return false
		}
	} catch {
		// Status unread — MFA defaults off; treat session as usable.
	}

	await navigateAfterAuth(router, postAuthRedirectPath, options)
	return false
}

/**
 * After OAuth or successful MFA, resolve the next route. Calling `authProfile.me()`
 * ensures a client profile exists and triggers DocOnChain organization auto-join
 * when configured.
 */
export async function navigateAfterAuth(
	router: AppRouterInstance,
	postAuthRedirectPath?: string | null,
	options?: NavigateAfterAuthOptions
): Promise<void> {
	const storedRedirect = safeAppPath(
		peekPostLoginRedirect() ?? postAuthRedirectPath?.trim() ?? null
	)

	let me: UserProfile | undefined
	try {
		me = (await rpc.authProfile.me()) as UserProfile | undefined
	} catch (error) {
		console.error("[Auth] profile/me after sign-in (auto-join)", error)
	}
	await flushPartnerReferral()

	if (storedRedirect) {
		// Always persist the return (cookie + sessionStorage) before any gate detour so
		// /platform-entry can resume Message/Book after terms/KYC.
		savePostLoginRedirect(storedRedirect)
		const profileReady = Boolean(
			me && me.termsAcceptedAt !== undefined && me.identityStatus !== undefined
		)
		// If /me failed or is incomplete, keep the redirect for platform-entry / retry.
		// Consuming here would drop QR / booking callbacks for new users.
		const gated =
			!profileReady || !me
				? true
				: needsPlatformEntryModal({
						termsAcceptedAt: me.termsAcceptedAt ?? null,
						identityStatus: me.identityStatus,
						role: me.role,
					})
		if (gated) {
			// Public /u/... does not run the (site) platform-entry redirect; sending gated
			// users there opens Message/Book UI that the API then 403s.
			replaceRoute(router, "/platform-entry", options)
			return
		}
		// Keep a profile-chat link until QChat opens it. Consuming here would drop the
		// callback when a later gate (or refresh) replaces the URL.
		if (!isProfileChatReturn(storedRedirect)) {
			consumePostLoginRedirect()
		}
		replaceRoute(router, storedRedirect, options)
		return
	}

	let nextPath: Route = "/dashboard"
	if (me) {
		if (isAdminRole(me.role)) {
			// "/admin", or the Operations Admin's landing page (T-008).
			nextPath = homeHrefForRole(me.role)
		} else if (me.role === "secretary") {
			nextPath = "/secretary"
		} else if (me.role === "warehouse") {
			nextPath = "/warehouse"
		} else if (me.role === "accounting") {
			nextPath = "/accounting"
		} else if (me.role === "sales") {
			nextPath = "/sales"
		}
	}

	replaceRoute(router, nextPath, options)
}
