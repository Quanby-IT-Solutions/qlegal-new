import { useMutation, useQuery } from "@tanstack/react-query"

import type {
	CapturePresenceAnchorInput,
	CapturePresenceInput,
	PresenceAnchorCaptureResult,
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
			getPresenceStatus: (input: { appointmentId: string }) => Promise<PresenceStatusResult>
			capturePresence: (input: CapturePresenceInput) => Promise<PresenceCaptureResult>
			captureEnpAnchor: (input: CapturePresenceAnchorInput) => Promise<PresenceAnchorCaptureResult>
		}
	}
}

/**
 * Polls the presence gate state for the in-person QuickSign sign page until `gateOpen` flips
 * true. The gate opens on the signer's liveness alone; location and proximity are information.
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
