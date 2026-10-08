"use client"

import * as React from "react"

import { isUnauthorizedQueryError } from "@/core/lib/is-unauthorized-query-error"
import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { recoverInvalidPlatformSession } from "@/features/auth/lib/recover-invalid-platform-session"

const RETRY_MS = 2 * 60_000

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const rpc = orpcClient as any

/**
 * Triggers GET /profile/me for signed-in users without requiring logout/login.
 * Backend auto-join runs fire-and-forget on /me and /bootstrap.
 */
export function DoconchainOrgAutoJoinSync() {
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id
	const lastAttemptAtRef = React.useRef(0)
	const isRecoveringAuthRef = React.useRef(false)

	const syncDoconchainOrg = React.useCallback(() => {
		if (!userId) return
		if (isRecoveringAuthRef.current) return
		const now = Date.now()
		if (now - lastAttemptAtRef.current < RETRY_MS) return
		lastAttemptAtRef.current = now
		void rpc.authProfile.me().catch(async (error: unknown) => {
			if (!isUnauthorizedQueryError(error)) return
			isRecoveringAuthRef.current = true
			await recoverInvalidPlatformSession()
		})
	}, [userId])

	React.useEffect(() => {
		syncDoconchainOrg()
	}, [syncDoconchainOrg])

	React.useEffect(() => {
		if (!userId) return
		const onVisible = () => {
			if (document.visibilityState === "visible") syncDoconchainOrg()
		}
		const onFocus = () => syncDoconchainOrg()
		document.addEventListener("visibilitychange", onVisible)
		window.addEventListener("focus", onFocus)
		return () => {
			document.removeEventListener("visibilitychange", onVisible)
			window.removeEventListener("focus", onFocus)
		}
	}, [syncDoconchainOrg, userId])

	return null
}
