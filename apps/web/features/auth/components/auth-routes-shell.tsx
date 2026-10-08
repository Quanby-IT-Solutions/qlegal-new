"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"

import { sessionOptions } from "@/features/auth/api/session.hooks"
import { FullPageSocialAuth } from "@/features/auth/components/full-page-social-auth"
import { clearBetterAuthBrowserState } from "@/features/auth/lib/clear-better-auth-cookies"
import { ensureGuestAuthOrNavigate } from "@/features/auth/lib/navigate-after-auth"
import {
	readPostLoginRedirectFromQuery,
	savePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"
import { prepareFreshAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"
import { usePartnerReferralCapture } from "@/features/partner-connect/lib/partner-referral"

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
	usePartnerReferralCapture()
	const { data: session, isPending } = useQuery({
		...sessionOptions,
		staleTime: 0,
		refetchOnMount: "always",
	})
	const redirectedRef = React.useRef(false)
	const [initialSessionResolved, setInitialSessionResolved] = React.useState(false)
	const [staleSessionIgnored, setStaleSessionIgnored] = React.useState(false)

	React.useEffect(() => {
		if (!isPending) {
			setInitialSessionResolved(true)
		}
	}, [isPending])

	React.useEffect(() => {
		if (isPending || !session?.user || redirectedRef.current || staleSessionIgnored) return
		redirectedRef.current = true
		void (async () => {
			try {
				const canSignIn = await ensureGuestAuthOrNavigate(router, postAuthRedirectPath, {
					documentReload: true,
				})
				if (!canSignIn) return

				// The session is definitively not usable, but the browser may still
				// have stale HttpOnly cookies (e.g. after changing BETTER_AUTH_COOKIE_DOMAIN).
				// Better Auth can reliably clear those via signOut().
				await prepareFreshAuthSignIn()

				redirectedRef.current = false
				setStaleSessionIgnored(true)
			} catch {
				await prepareFreshAuthSignIn()
				setStaleSessionIgnored(true)
				redirectedRef.current = false
			}
		})()
	}, [isPending, postAuthRedirectPath, router, session?.user, staleSessionIgnored])

	// Only blank during the first session check — never on focus/refetch, or Alt-Tab
	// unmounts the form and looks like a full refresh.
	if (!initialSessionResolved && isPending) {
		return null
	}

	if (session?.user && !staleSessionIgnored) {
		return null
	}

	return (
		<>
			<FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			<PostLoginRedirectSync />
		</>
	)
}
