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

/** Query flag when Google/password SSO lands on an operator portal without that role. */
export const OPERATOR_ACCESS_DENIED_ERROR = "operator_access_denied"

type OperatorPortalGate = {
	home: string
	signIn: string
	allowed: (role: string | null | undefined) => boolean
}

const OPERATOR_PORTAL_GATES: OperatorPortalGate[] = [
	{
		home: "/accounting",
		signIn: "/accounting/signin",
		allowed: role => role === "accounting",
	},
	{
		home: "/sales",
		signIn: "/sales/signin",
		allowed: role => role === "sales",
	},
	{
		home: "/warehouse",
		signIn: "/warehouse/signin",
		allowed: role => role === "warehouse",
	},
	{
		home: "/admin",
		signIn: "/admin/signin",
		allowed: role => isAdminRole(role),
	},
]

/** Pure helper — which operator portal a post-login path targets, if any. */
export function matchOperatorPortalGate(path: string): OperatorPortalGate | null {
	const normalized = path.split("?")[0]?.split("#")[0] ?? path
	return (
		OPERATOR_PORTAL_GATES.find(
			gate => normalized === gate.home || normalized.startsWith(`${gate.home}/`)
		) ?? null
	)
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
 *
 * Operator portals (`/accounting`, `/sales`, …) require a matching platform role.
 * Google SSO alone does not grant that role — wrong accounts are signed out and
 * sent back to the portal sign-in page instead of the client dashboard/terms gate.
 */
export async function navigateAfterAuth(
	router: AppRouterInstance,
	postAuthRedirectPath?: string | null,
	options?: NavigateAfterAuthOptions
): Promise<void> {
	const storedRedirect = safeAppPath(
		consumePostLoginRedirect() ?? postAuthRedirectPath?.trim() ?? null
	)

	let me: UserProfile | undefined
	try {
		me = (await rpc.authProfile.me()) as UserProfile | undefined
	} catch (error) {
		console.error("[Auth] profile/me after sign-in (auto-join)", error)
	}

	if (storedRedirect) {
		const gate = matchOperatorPortalGate(storedRedirect)
		if (gate && !gate.allowed(me?.role)) {
			try {
				await authClient.signOut()
			} catch {
				/* still bounce to the portal sign-in */
			}
			replaceRoute(
				router,
				`${gate.signIn}?error=${OPERATOR_ACCESS_DENIED_ERROR}`,
				options
			)
			return
		}
		replaceRoute(router, storedRedirect, options)
		return
	}

	let nextPath: Route = "/dashboard"
	if (me) {
		if (isAdminRole(me.role)) {
			nextPath = "/admin"
		} else if (me.role === "secretary") {
			nextPath = "/secretary"
		} else if (me.role === "warehouse") {
			nextPath = "/warehouse"
		} else if (me.role === "accounting") {
			nextPath = "/accounting"
		} else if (me.role === "sales") {
			nextPath = "/sales"
		} else if (shouldRedirectToOnboarding(me)) {
			nextPath = "/onboarding"
		}
	}

	replaceRoute(router, nextPath, options)
}
