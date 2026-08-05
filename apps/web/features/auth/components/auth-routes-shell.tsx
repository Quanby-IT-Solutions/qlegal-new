"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { authClient } from "@/services/better-auth/auth-client"
import { FullPageSocialAuth } from "@/features/auth/components/full-page-social-auth"
import { ensureGuestAuthOrNavigate } from "@/features/auth/lib/navigate-after-auth"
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
 * A Better Auth cookie may exist before email MFA completes. Submit handlers own
 * post-login navigation to `/mfa`. This shell only bounces away when a session
 * already existed on first paint (revisit / other tab), and always MFA-gates via
 * `ensureGuestAuthOrNavigate` — never `navigateAfterAuth` alone.
 */
export function AuthRoutesShell() {
	const pathname = usePathname()
	const router = useRouter()
	const searchParams = useSearchParams()
	const mode = pathname === "/register" ? "register" : "login"
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)
	const { data: session, isPending } = authClient.useSession()
	const redirectedRef = React.useRef(false)
	const hadSessionOnFirstResolveRef = React.useRef<boolean | null>(null)
	const [initialSessionResolved, setInitialSessionResolved] = React.useState(false)

	React.useEffect(() => {
		if (isPending) return
		setInitialSessionResolved(true)
		if (hadSessionOnFirstResolveRef.current === null) {
			hadSessionOnFirstResolveRef.current = Boolean(session?.user)
		}
	}, [isPending, session?.user])

	React.useEffect(() => {
		if (isPending || !session?.user || redirectedRef.current) return
		// Credentials/OAuth submit handlers navigate to `/mfa` after sign-in.
		// Only auto-leave the guest form when a session was already present on first paint.
		if (hadSessionOnFirstResolveRef.current !== true) return
		redirectedRef.current = true
		void ensureGuestAuthOrNavigate(router, postAuthRedirectPath)
	}, [isPending, postAuthRedirectPath, router, session?.user])

	// Only blank during the first session check — never on focus/refetch, or Alt-Tab
	// unmounts the form and looks like a full refresh.
	if (!initialSessionResolved && isPending) {
		return null
	}

	// Existing session on arrival: hide the form while MFA/app redirect runs.
	// Do not blank the form when the session appears mid-submit — that raced
	// `navigateAfterAuth` to the landing/dashboard and left a dark empty /login.
	if (session?.user && hadSessionOnFirstResolveRef.current === true) {
		return null
	}

	return (
		<>
			<FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			<PostLoginRedirectSync />
		</>
	)
}
