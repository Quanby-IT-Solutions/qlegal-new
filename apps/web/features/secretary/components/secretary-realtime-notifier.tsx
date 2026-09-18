"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC query key inference gap
const api = orpc as any

/** Refresh every secretary queue when an appointment event changes its scope. */
export function SecretaryRealtimeNotifier() {
	const queryClient = useQueryClient()

	React.useEffect(() => {
		const invalidate = () => {
			void queryClient.invalidateQueries({ queryKey: api.secretary.key() })
		}

		const unsubscribers = [
			subscribeQlegalEvent("appointments:pending", invalidate),
			subscribeQlegalEvent("appointments:updated", invalidate),
			subscribeQlegalEvent("appointments:payment-updated", invalidate),
			subscribeQlegalEvent("appointment-reassignment:requested", invalidate),
			subscribeQlegalEvent("document-review:pending", invalidate),
			subscribeQlegalEvent("document-review:open", invalidate),
			subscribeQlegalEvent("document-review:updated", invalidate),
		]

		return () => {
			for (const unsubscribe of unsubscribers) unsubscribe()
		}
	}, [queryClient])

	return null
}
