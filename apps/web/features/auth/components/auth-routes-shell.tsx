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
 * If a session appears (e.g. login completed in another tab), leave the guest form
 * so a second sign-in cannot replace that session. Submit paths also re-check via
 * `ensureGuestAuthOrNavigate`.
 */
export function AuthRoutesShell() {
	const pathname = usePathname()
	const router = useRouter()
	const searchParams = useSearchParams()
	const mode = pathname === "/register" ? "register" : "login"
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)
	const { data: session, isPending } = authClient.useSession()
	const redirectedRef = React.useRef(false)
	const [initialSessionResolved, setInitialSessionResolved] = React.useState(false)

	React.useEffect(() => {
		if (!isPending) {
			setInitialSessionResolved(true)
		}
	}, [isPending])

	React.useEffect(() => {
		if (isPending || !session?.user || redirectedRef.current) return
		redirectedRef.current = true
		void navigateAfterAuth(router, postAuthRedirectPath, { documentReload: true })
	}, [isPending, postAuthRedirectPath, router, session?.user])

	// Only blank during the first session check — never on focus/refetch, or Alt-Tab
	// unmounts the form and looks like a full refresh.
	if (!initialSessionResolved && isPending) {
		return null
	}

	if (session?.user) {
		return null
	}

	return (
		<>
			<FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			<PostLoginRedirectSync />
		</>
	)
}
