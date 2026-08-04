"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { authClient } from "@/services/better-auth/auth-client"
import { FullPageSocialAuth } from "@/features/auth/components/full-page-social-auth"
import { navigateAfterAuth } from "@/features/auth/lib/navigate-after-auth"
import {
	readPostLoginRedirectFromQuery,
	savePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"

function PostLoginRedirectSync() {
	const searchParams = useSearchParams()
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)

	React.useEffect(() => {
		if (postAuthRedirectPath) savePostLoginRedirect(postAuthRedirectPath)
	}, [postAuthRedirectPath])

	return null
}

/**
 * Shared login/register shell mounted in the auth route layout so tab switches
 * between /login and /register do not remount the page and replay entrance animations.
 *
 * Also watches the session so a login completed in another tab cannot leave this
 * tab on the guest form (where a second sign-in would replace the session).
 */
export function AuthRoutesShell() {
	const pathname = usePathname()
	const router = useRouter()
	const searchParams = useSearchParams()
	const mode = pathname === "/register" ? "register" : "login"
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)
	const { data: session, isPending, refetch } = authClient.useSession()
	const redirectedRef = React.useRef(false)

	React.useEffect(() => {
		const syncSession = () => {
			void refetch()
		}
		const onVisibility = () => {
			if (document.visibilityState === "visible") syncSession()
		}
		window.addEventListener("focus", syncSession)
		document.addEventListener("visibilitychange", onVisibility)
		const intervalId = window.setInterval(syncSession, 4_000)
		return () => {
			window.removeEventListener("focus", syncSession)
			document.removeEventListener("visibilitychange", onVisibility)
			window.clearInterval(intervalId)
		}
	}, [refetch])

	React.useEffect(() => {
		if (isPending || !session?.user || redirectedRef.current) return
		redirectedRef.current = true
		void navigateAfterAuth(router, postAuthRedirectPath)
	}, [isPending, postAuthRedirectPath, router, session?.user])

	if (isPending || session?.user) {
		return null
	}

	return (
		<>
			<FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			<PostLoginRedirectSync />
		</>
	)
}
