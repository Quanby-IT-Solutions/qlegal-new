"use client"

import * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"

import { FullPageSocialAuth } from "@/features/auth/components/full-page-social-auth"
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
 */
export function AuthRoutesShell() {
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const mode = pathname === "/register" ? "register" : "login"
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)

	return (
		<>
			<FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			<PostLoginRedirectSync />
		</>
	)
}
