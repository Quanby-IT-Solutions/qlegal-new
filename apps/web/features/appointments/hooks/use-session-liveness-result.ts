import { useQuery } from "@tanstack/react-query"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const rpc = orpcClient as any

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

	return useQuery({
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
		enabled: enabled && Boolean(transactionId) && (useDaily || Boolean(appointmentId)),
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: 1000 * 60 * 10,
		retry: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		refetchOnMount: false,
	})
}
