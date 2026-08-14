import type { Route } from "next"
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"

import type { UserProfile } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"

import { isAdminRole } from "./admin-role"
import { consumePostLoginRedirect } from "./post-login-redirect"
import { shouldRedirectToOnboarding } from "./should-redirect-to-onboarding"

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

export async function navigateToEmailVerification(
	router: AppRouterInstance,
	options?: NavigateAfterAuthOptions
): Promise<void> {
	replaceRoute(router, "/verify-email", options)
}

function sessionEmailUnverified(
	session: { user?: { emailVerified?: boolean | null } } | null | undefined
): boolean {
	return session?.user?.emailVerified === false
}

/**
 * Email/password auth must complete `/mfa` when platform MFA is required.
 * If MFA is disabled (or already verified for this session), continue into the app.
 * Do not consume the stored post-login redirect here; MFA success will use it.
 */
export async function navigateToMfa(
	router: AppRouterInstance,
	postAuthRedirectPath?: string | null,
	options?: NavigateAfterAuthOptions
): Promise<void> {
	try {
		const existing = await authClient.getSession()
		if (sessionEmailUnverified(existing.data)) {
			await navigateToEmailVerification(router, options)
			return
		}
	} catch {
		// Session unread — continue to MFA/app gates.
	}

	try {
		const mfa = (await rpc.emailMfa.status()) as { mfaVerified?: boolean }
		if (mfa.mfaVerified !== false) {
			await navigateAfterAuth(router, postAuthRedirectPath, options)
			return
		}
	} catch {
		// Status unread — MFA defaults off; continue into the app.
		await navigateAfterAuth(router, postAuthRedirectPath, options)
		return
	}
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

	if (sessionEmailUnverified(existing.data)) {
		await navigateToEmailVerification(router, options)
		return false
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
		consumePostLoginRedirect() ?? postAuthRedirectPath?.trim() ?? null
	)
	if (storedRedirect) {
		replaceRoute(router, storedRedirect, options)
		return
	}

	let nextPath: Route = "/dashboard"
	try {
		const me = (await rpc.authProfile.me()) as UserProfile | undefined

		if (isAdminRole(me?.role)) {
			nextPath = "/admin"
		} else if (me && shouldRedirectToOnboarding(me)) {
			nextPath = "/onboarding"
		}
	} catch (error) {
		console.error("[Auth] profile/me after sign-in (redirect decision)", error)
	}

	replaceRoute(router, nextPath, options)
}
