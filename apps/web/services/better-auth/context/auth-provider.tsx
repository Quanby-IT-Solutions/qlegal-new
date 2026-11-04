"use client"

import { useEffect, type PropsWithChildren } from "react"
import * as Sentry from "@sentry/nextjs"

import { authClient } from "../auth-client"

/**
 * Wrapper for components that need Better Auth hooks.
 *
 * Better Auth's React client does not require a dedicated context provider,
 * but having a component makes it easier to swap in additional logic later
 * (e.g., refreshed session handling).
 */
export function AuthProvider({ children }: PropsWithChildren) {
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id

	// Id only — never email/name (legal product; automatic PII collection is off).
	useEffect(() => {
		Sentry.setUser(userId ? { id: userId } : null)
	}, [userId])

	return children
}
