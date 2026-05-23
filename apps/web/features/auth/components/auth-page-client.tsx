"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import { FullPageSocialAuth } from "@/features/auth/components/full-page-social-auth"
import {
	readPostLoginRedirectFromQuery,
	savePostLoginRedirect,
} from "@/features/auth/lib/post-login-redirect"

export function AuthPageClient({ mode }: { mode: "login" | "register" }) {
	const searchParams = useSearchParams()
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)

	React.useEffect(() => {
		if (postAuthRedirectPath) savePostLoginRedirect(postAuthRedirectPath)
	}, [postAuthRedirectPath])

	return <FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
}
