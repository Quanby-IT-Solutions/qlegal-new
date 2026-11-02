"use client"

import * as React from "react"

import { subscribeQlegalSocketConnected } from "@/services/ws/ws-client"

/**
 * SE-5: user-room emits have no replay, so events fired while the socket was
 * down are gone. When the connection comes back, refetch to converge on the
 * current state. Fires only on an observed disconnect → reconnect edge, never
 * on mount (the subscription reports the current state immediately).
 */
export function useRefetchOnSocketReconnect(refetch: () => void): void {
	const refetchRef = React.useRef(refetch)
	React.useEffect(() => {
		refetchRef.current = refetch
	})

	React.useEffect(() => {
		let previous: boolean | null = null
		return subscribeQlegalSocketConnected(connected => {
			if (previous === false && connected) refetchRef.current()
			previous = connected
		})
	}, [])
}
