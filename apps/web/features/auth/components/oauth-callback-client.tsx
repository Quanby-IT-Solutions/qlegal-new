"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { clearPendingOAuthRole } from "@/features/auth/lib/oauth-pending-role"
import { consumePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { shouldRedirectToOnboarding } from "@/features/auth/lib/should-redirect-to-onboarding"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- NestedClient inference gap vs OpenAPI link
const rpc = orpcClient as any

export function OAuthCallbackClient() {
	const router = useRouter()
	const ran = React.useRef(false)
	const { data: session, isPending: sessionPending } = authClient.useSession()

	React.useEffect(() => {
		if (sessionPending || ran.current) return
		if (!session?.user?.id) {
			router.replace("/login")
			return
		}
		ran.current = true

		void (async () => {
			clearPendingOAuthRole()
			const storedRedirect = consumePostLoginRedirect()
			if (storedRedirect) {
				router.replace(storedRedirect as Route)
				return
			}
			let nextPath = "/dashboard"
			try {
				const me = (await rpc.authProfile.me()) as UserProfile | undefined
				if (me && shouldRedirectToOnboarding(me)) {
					nextPath = "/onboarding"
				}
			} catch (e) {
				console.error("[OAuth callback] profile/me (redirect decision)", e)
			}
			router.replace(nextPath as Route)
		})()
	}, [sessionPending, session?.user?.id, router])

	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
			<p className="text-muted-foreground text-sm">Signing you in…</p>
		</div>
	)
}
