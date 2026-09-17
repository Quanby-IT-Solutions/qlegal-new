import { useMutation, useQuery } from "@tanstack/react-query"

import type {
	CapturePresenceAnchorInput,
	CapturePresenceInput,
	PresenceAnchorCaptureResult,
	PresenceAnchorStatusResult,
	PresenceCaptureResult,
	PresenceStatusResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { useQlegalSocketConnected } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type PresenceClient = {
	session: {
		presence: {
			getPresenceStatus: (input: {
				appointmentId: string
			}) => Promise<PresenceStatusResult>
			getEnpAnchorStatus: (input: {
				appointmentId: string
			}) => Promise<PresenceAnchorStatusResult>
			capturePresence: (input: CapturePresenceInput) => Promise<PresenceCaptureResult>
			captureEnpAnchor: (
				input: CapturePresenceAnchorInput
			) => Promise<PresenceAnchorCaptureResult>
		}
	}
}

/**
 * Polls the mutual presence gate state for the in-person QuickSign sign page. The
 * hard mutual check-in means we keep refetching until `gateOpen` flips true (the
 * counterpart has also captured a fresh nearby + liveness-pass presence).
 */
export function usePresenceStatusQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	const socketConnected = useQlegalSocketConnected()

	return useQuery<PresenceStatusResult>({
		...api.session.presence.getPresenceStatus.queryOptions({
			input: { appointmentId: appointmentId ?? "__none__" },
		}),
		queryFn: async () =>
			(orpcClient as unknown as PresenceClient).session.presence.getPresenceStatus({
				appointmentId: appointmentId ?? "__none__",
			}),
		enabled: Boolean(appointmentId) && (options?.enabled ?? true),
		staleTime: 5_000,
		refetchInterval: query => {
			const data = query.state.data
			if (data?.gateOpen) return false
			if (socketConnected) return false
			return 4_000
		},
	})
}

export function useEnpAnchorStatusQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<PresenceAnchorStatusResult>({
		...api.session.presence.getEnpAnchorStatus.queryOptions({
			input: { appointmentId: appointmentId ?? "__none__" },
		}),
		queryFn: async () =>
			(orpcClient as unknown as PresenceClient).session.presence.getEnpAnchorStatus({
				appointmentId: appointmentId ?? "__none__",
			}),
		enabled: Boolean(appointmentId) && (options?.enabled ?? true),
		staleTime: 5_000,
		refetchInterval: query => {
			const data = query.state.data
			if (data?.anchorCaptured && data.anchorFresh) return false
			return 4_000
		},
	})
}

export function useCapturePresenceMutation() {
	return useMutation({
		mutationFn: async (input: CapturePresenceInput) =>
			(orpcClient as unknown as PresenceClient).session.presence.capturePresence(input),
	})
}

export function useCaptureEnpAnchorMutation() {
	return useMutation({
		mutationFn: async (input: CapturePresenceAnchorInput) =>
			(orpcClient as unknown as PresenceClient).session.presence.captureEnpAnchor(input),
	})
}
