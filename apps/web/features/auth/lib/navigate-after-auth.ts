import type { Route } from "next"
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"

import type { UserProfile } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"

import { consumePostLoginRedirect } from "./post-login-redirect"
import { shouldRedirectToOnboarding } from "./should-redirect-to-onboarding"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- NestedClient inference gap vs OpenAPI link
const rpc = orpcClient as any

async function waitForAuthenticatedSession(maxMs = 5_000): Promise<boolean> {
	const deadline = Date.now() + maxMs
	while (Date.now() < deadline) {
		const result = await authClient.getSession()
		if (!result.error && result.data?.user?.id) return true
		await new Promise(resolve => setTimeout(resolve, 100))
	}
	return false
}

/**
 * After any successful sign-in (email, Google OAuth callback, etc.), resolve the next
 * route. Calling `authProfile.me()` ensures a client profile exists and triggers
 * DocOnChain organization auto-join when configured (same as OAuth flow).
 */
export async function navigateAfterAuth(
	router: AppRouterInstance,
	postAuthRedirectPath?: string | null
): Promise<void> {
	const storedRedirect = consumePostLoginRedirect() ?? postAuthRedirectPath?.trim() ?? null
	if (storedRedirect) {
		router.replace(storedRedirect as Route)
		router.refresh()
		return
	}

	let nextPath: Route = "/dashboard"
	try {
		if (!(await waitForAuthenticatedSession())) {
			console.warn("[Auth] session not ready after sign-in; skipping profile/me")
		} else {
			const me = (await rpc.authProfile.me()) as UserProfile | undefined
			if (me && shouldRedirectToOnboarding(me)) {
				nextPath = "/onboarding"
			}
		}
	} catch (error) {
		console.error("[Auth] profile/me after sign-in (redirect decision)", error)
	}

	router.replace(nextPath)
	router.refresh()
}
