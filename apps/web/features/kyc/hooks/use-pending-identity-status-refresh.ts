"use client"

import * as React from "react"

import type { UserProfile } from "@repo/contracts"

import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { startPendingIdentityRefreshLoop } from "@/features/kyc/lib/pending-identity-refresh-loop"
import { useRefreshHypervergeStatusMutation } from "@/features/onboarding/api/onboarding.hooks"

/**
 * While identity is "In progress", keep asking the server to pick up a late HyperVerge result, and
 * re-read the profile the moment the server pushes `identity:updated`.
 */
export function usePendingIdentityStatusRefresh(
	profile: Pick<UserProfile, "identityStatus"> | null | undefined,
	refetch: () => unknown
): void {
	const pending = profile?.identityStatus === "pending"
	const { mutateAsync } = useRefreshHypervergeStatusMutation()
	const refreshRef = React.useRef(mutateAsync)
	const refetchRef = React.useRef(refetch)

	React.useEffect(() => {
		refreshRef.current = mutateAsync
		refetchRef.current = refetch
	}, [mutateAsync, refetch])

	React.useEffect(() => {
		if (!pending) return
		return subscribeQlegalEvent("identity:updated", () => {
			void refetchRef.current()
		})
	}, [pending])

	React.useEffect(() => {
		if (!pending) return
		const stop = startPendingIdentityRefreshLoop({
			refresh: () => refreshRef.current(),
			refetch: () => refetchRef.current(),
		})
		return stop ?? undefined
	}, [pending])
}
