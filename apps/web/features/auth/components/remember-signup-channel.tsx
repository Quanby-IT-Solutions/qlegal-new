"use client"

import * as React from "react"

import type { SessionBootstrap } from "@repo/contracts"

import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { rememberSignupChannel } from "@/features/auth/lib/logout-channel"

/**
 * While signed in, remembers the account's partner channel (`users.signup_channel` from
 * `/profile/bootstrap`) so a later logout, session expiry or unauthenticated redirect sends the
 * user to that channel's sign-in page. Renders nothing.
 */
export function RememberSignupChannel() {
	const bootstrapQ = useSessionBootstrapQuery()
	const bootstrap = bootstrapQ.data as (SessionBootstrap & { signupChannel?: unknown }) | undefined
	const channel = bootstrap && "signupChannel" in bootstrap ? bootstrap.signupChannel : undefined

	React.useEffect(() => {
		rememberSignupChannel(channel)
	}, [channel])

	return null
}
