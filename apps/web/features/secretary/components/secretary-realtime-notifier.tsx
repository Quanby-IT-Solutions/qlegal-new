"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC query key inference gap
const api = orpc as any

const INVALIDATE_DEBOUNCE_MS = 400

/** Refresh every secretary queue when an appointment event changes its scope. */
export function SecretaryRealtimeNotifier() {
	const queryClient = useQueryClient()

	React.useEffect(() => {
		let timeoutId: ReturnType<typeof setTimeout> | undefined

		const invalidate = () => {
			if (timeoutId !== undefined) clearTimeout(timeoutId)
			timeoutId = setTimeout(() => {
				timeoutId = undefined
				void queryClient.invalidateQueries({ queryKey: api.secretary.key() })
			}, INVALIDATE_DEBOUNCE_MS)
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
			if (timeoutId !== undefined) clearTimeout(timeoutId)
			for (const unsubscribe of unsubscribers) unsubscribe()
		}
	}, [queryClient])

	return null
}
