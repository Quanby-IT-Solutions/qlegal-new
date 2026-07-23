"use client"

import * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"

import { AuthUiVariantToggle } from "@/features/auth/components/auth-ui-variant-toggle"
import { FullPageSocialAuthClassic } from "@/features/auth/components/full-page-social-auth-classic"
import { FullPageSocialAuth } from "@/features/auth/components/full-page-social-auth"
import {
	AUTH_UI_QUERY_KEY,
	type AuthUiVariant,
	parseAuthUiVariant,
	readStoredAuthUiVariant,
	storeAuthUiVariant,
} from "@/features/auth/lib/auth-ui-variant"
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

function useAuthUiVariant(): AuthUiVariant {
	const searchParams = useSearchParams()
	const fromQuery = searchParams.get(AUTH_UI_QUERY_KEY)
	const [variant, setVariant] = React.useState<AuthUiVariant>(() =>
		fromQuery ? parseAuthUiVariant(fromQuery) : "current"
	)

	React.useEffect(() => {
		if (fromQuery) {
			const next = parseAuthUiVariant(fromQuery)
			storeAuthUiVariant(next)
			setVariant(next)
			return
		}
		setVariant(readStoredAuthUiVariant())
	}, [fromQuery])

	return fromQuery ? parseAuthUiVariant(fromQuery) : variant
}

/**
 * Shared login/register shell mounted in the auth route layout so tab switches
 * between /login and /register do not remount the page and replay entrance animations.
 *
 * Supports layout comparison via `?ui=classic` vs `?ui=current` (default redesign).
 */
export function AuthRoutesShell() {
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const mode = pathname === "/register" ? "register" : "login"
	const postAuthRedirectPath = readPostLoginRedirectFromQuery(searchParams)
	const uiVariant = useAuthUiVariant()

	return (
		<>
			{uiVariant === "classic" ? (
				<FullPageSocialAuthClassic mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			) : (
				<FullPageSocialAuth mode={mode} postAuthRedirectPath={postAuthRedirectPath} />
			)}
			<AuthUiVariantToggle variant={uiVariant} />
			<PostLoginRedirectSync />
		</>
	)
}
