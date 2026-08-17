"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import type { UserProfile } from "@repo/contracts"

import { applyFirmThemeVars, firmThemeCssVars } from "@/core/lib/firm-branding"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function FirmThemeApplier() {
	const { data: session } = authClient.useSession()
	const signedIn = Boolean(session?.user)
	const profileQ = useQuery<UserProfile>({
		...api.authProfile.me.queryOptions({
			staleTime: 60 * 1000,
		}),
		enabled: signedIn,
	})
	const branding = signedIn ? (profileQ.data?.firmBranding ?? null) : null

	React.useEffect(() => {
		applyFirmThemeVars(document.documentElement.style, firmThemeCssVars(branding))
		return () => {
			applyFirmThemeVars(document.documentElement.style, null)
		}
	}, [branding])

	return null
}
