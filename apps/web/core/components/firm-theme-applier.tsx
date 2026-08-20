"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import type { SessionBootstrap } from "@repo/contracts"

import { applyFirmThemeVars, firmThemeCssVars } from "@/core/lib/firm-branding"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function FirmThemeApplier() {
	const { data: session } = authClient.useSession()
	const signedIn = Boolean(session?.user)
	const bootstrapQ = useQuery<SessionBootstrap>({
		...api.authProfile.bootstrap.queryOptions({
			staleTime: 60 * 1000,
		}),
		enabled: signedIn,
	})
	const branding = signedIn ? (bootstrapQ.data?.firmBranding ?? null) : null
	const primaryColor = branding?.primaryColor ?? null
	const accentColor = branding?.accentColor ?? null

	React.useEffect(() => {
		const root = document.documentElement
		const vars = firmThemeCssVars({ primaryColor, accentColor })
		applyFirmThemeVars(root.style, vars)
		root.classList.toggle("firm-themed", Boolean(vars))
		return () => {
			applyFirmThemeVars(root.style, null)
			root.classList.remove("firm-themed")
		}
	}, [primaryColor, accentColor])

	return null
}
