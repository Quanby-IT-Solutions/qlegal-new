import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CompleteDailyLivenessInput,
	CompleteSessionLivenessResponse,
	SessionLivenessStatus,
	StartDailyLivenessInput,
	StartHostedLivenessResponse,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type SessionClient = {
	session: {
		getDailyLivenessStatus: () => Promise<SessionLivenessStatus>
		startDailyLiveness: (input: StartDailyLivenessInput) => Promise<StartHostedLivenessResponse>
		completeDailyLiveness: (
			input: CompleteDailyLivenessInput
		) => Promise<CompleteSessionLivenessResponse>
	}
}

function invalidateDailyLivenessCaches(queryClient: ReturnType<typeof useQueryClient>) {
	void queryClient.invalidateQueries({
		queryKey: api.session.getDailyLivenessStatus.queryOptions().queryKey,
	})
	void queryClient.invalidateQueries({
		queryKey: api.authProfile.me.queryOptions().queryKey,
	})
	void queryClient.invalidateQueries({
		queryKey: api.authProfile.bootstrap.queryOptions().queryKey,
	})
}

export function useDailyLivenessStatusQuery(options?: {
	enabled?: boolean
	refetchIntervalMs?: number | false
	staleTime?: number
}) {
	return useQuery<SessionLivenessStatus>({
		...api.session.getDailyLivenessStatus.queryOptions(),
		queryFn: async () =>
			(orpcClient as unknown as SessionClient).session.getDailyLivenessStatus(),
		enabled: options?.enabled ?? true,
		staleTime: options?.staleTime ?? 5 * 1000,
		refetchOnMount: "always",
		refetchInterval: options?.refetchIntervalMs === false ? false : options?.refetchIntervalMs,
	})
}

export function useStartDailyLivenessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: StartDailyLivenessInput = {}) =>
			(orpcClient as unknown as SessionClient).session.startDailyLiveness(input),
		onSuccess: (result: StartHostedLivenessResponse) => {
			if (result?.alreadyVerified) {
				invalidateDailyLivenessCaches(queryClient)
			}
		},
	})
}

export function useCompleteDailyLivenessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CompleteDailyLivenessInput) =>
			(orpcClient as unknown as SessionClient).session.completeDailyLiveness(input),
		onSuccess: () => {
			invalidateDailyLivenessCaches(queryClient)
		},
	})
}
