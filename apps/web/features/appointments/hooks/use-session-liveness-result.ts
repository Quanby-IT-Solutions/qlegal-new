import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const rpc = orpcClient as any

/** Stop polling PENDING after this window; HyperVerge Output/Logs still not ready. */
export const LIVENESS_RESULT_PENDING_TIMEOUT_MS = 30_000

interface UseSessionLivenessResultOptions {
	appointmentId: string | null
	transactionId: string | null
	guestInviteToken?: string | null
	/** When true (or appointmentId missing), complete via daily liveness endpoint. */
	daily?: boolean
	enabled?: boolean
}

export function useSessionLivenessResult({
	appointmentId,
	transactionId,
	guestInviteToken,
	daily = false,
	enabled = true,
}: UseSessionLivenessResultOptions) {
	const useDaily = daily || (!appointmentId && !guestInviteToken)
	const [timedOut, setTimedOut] = useState(false)
	const startedAtRef = useRef<number | null>(null)

	useEffect(() => {
		if (!enabled || !transactionId) {
			startedAtRef.current = null
			setTimedOut(false)
			return
		}
		startedAtRef.current = Date.now()
		setTimedOut(false)
		const timer = globalThis.setTimeout(() => {
			setTimedOut(true)
		}, LIVENESS_RESULT_PENDING_TIMEOUT_MS)
		return () => globalThis.clearTimeout(timer)
	}, [enabled, transactionId, useDaily, appointmentId, guestInviteToken])

	const query = useQuery({
		queryKey: [
			"session-liveness-result",
			useDaily ? "daily" : appointmentId,
			transactionId,
			guestInviteToken ?? null,
		],
		queryFn: async () => {
			if (!transactionId) {
				throw new Error("Transaction ID is required")
			}
			if (useDaily) {
				return rpc.session.completeDailyLiveness({ transactionId })
			}
			if (!appointmentId) {
				throw new Error("Appointment and transaction ID are required")
			}
			return rpc.session.completeSessionLiveness({
				appointmentId,
				transactionId,
				...(guestInviteToken ? { guestInviteToken } : {}),
			})
		},
		enabled: enabled && Boolean(transactionId) && (useDaily || Boolean(appointmentId)) && !timedOut,
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: 1000 * 60 * 10,
		retry: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		refetchOnMount: false,
		/** Poll until webhook and/or Output/Logs enrich writes the decision. */
		refetchInterval: query => {
			if (timedOut) return false
			return query.state.data?.status === "PENDING" ? 1_500 : false
		},
	})

	return {
		...query,
		/** True when the wait window elapsed without VERIFIED/REJECTED. */
		timedOut:
			timedOut &&
			query.data?.status !== "VERIFIED" &&
			query.data?.status !== "REJECTED",
	}
}
