import type { Route } from "next"
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"

import type { UserProfile } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

import { consumePostLoginRedirect } from "./post-login-redirect"
import { shouldRedirectToOnboarding } from "./should-redirect-to-onboarding"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- NestedClient inference gap vs OpenAPI link
const rpc = orpcClient as any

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
		const me = (await rpc.authProfile.me()) as UserProfile | undefined
		if (me && shouldRedirectToOnboarding(me)) {
			nextPath = "/onboarding"
		}
	} catch (error) {
		console.error("[Auth] profile/me after sign-in (redirect decision)", error)
	}

	router.replace(nextPath)
	router.refresh()
}
