import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

interface DailyLivenessStatus {
	isVerified: boolean
	verifiedAt: string | null
	transactionId: string | null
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
	return useQuery<DailyLivenessStatus>({
		...api.session.getDailyLivenessStatus.queryOptions(),
		enabled: options?.enabled ?? true,
		staleTime: options?.staleTime ?? 5 * 1000,
		refetchOnMount: "always",
		refetchInterval: options?.refetchIntervalMs === false ? false : options?.refetchIntervalMs,
	})
}

export function useStartDailyLivenessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		...api.session.startDailyLiveness.mutationOptions({
			onSuccess: (result: { alreadyVerified?: boolean }) => {
				if (result?.alreadyVerified) {
					invalidateDailyLivenessCaches(queryClient)
				}
			},
		}),
	})
}

export function useCompleteDailyLivenessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		...api.session.completeDailyLiveness.mutationOptions({
			onSuccess: () => {
				invalidateDailyLivenessCaches(queryClient)
			},
		}),
	})
}
