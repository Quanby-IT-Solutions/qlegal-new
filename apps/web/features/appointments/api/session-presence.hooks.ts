import { useMutation, useQuery, type UseMutationResult } from "@tanstack/react-query"

import type {
	CapturePresenceAnchorInput,
	CapturePresenceInput,
	PresenceAnchorCaptureResult,
	PresenceAnchorStatusResult,
	PresenceCaptureResult,
	PresenceStatusResult,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { useQlegalSocketConnected } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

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
		enabled: Boolean(appointmentId) && (options?.enabled ?? true),
		staleTime: 5_000,
		refetchInterval: query => {
			if (query.state.data?.gateOpen) return false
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
		enabled: Boolean(appointmentId) && (options?.enabled ?? true),
		staleTime: 5_000,
		refetchInterval: query => {
			const data = query.state.data
			if (data?.anchorCaptured && data.anchorFresh) return false
			return 4_000
		},
	})
}

export function useCapturePresenceMutation(): UseMutationResult<
	PresenceCaptureResult,
	Error,
	CapturePresenceInput
> {
	return useMutation({
		...api.session.presence.capturePresence.mutationOptions(),
	}) as UseMutationResult<PresenceCaptureResult, Error, CapturePresenceInput>
}

export function useCaptureEnpAnchorMutation(): UseMutationResult<
	PresenceAnchorCaptureResult,
	Error,
	CapturePresenceAnchorInput
> {
	return useMutation({
		...api.session.presence.captureEnpAnchor.mutationOptions(),
	}) as UseMutationResult<PresenceAnchorCaptureResult, Error, CapturePresenceAnchorInput>
}
