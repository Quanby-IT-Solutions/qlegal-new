import {
	useMutation,
	useQuery,
	useQueryClient,
	type UseMutationResult,
	type UseQueryResult,
} from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

/** Matches `SessionLivenessStatusSchema` (daily + session status share the shape). */
export type DailyLivenessStatus = {
	isVerified: boolean
	verifiedAt: string | null
	transactionId: string | null
}

export type StartDailyLivenessResult = {
	redirectUrl: string | null
	transactionId: string
	workflowId: string
	alreadyVerified?: boolean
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
}): UseQueryResult<DailyLivenessStatus> {
	return useQuery({
		...api.session.getDailyLivenessStatus.queryOptions(),
		enabled: options?.enabled ?? true,
		staleTime: options?.staleTime ?? 5 * 1000,
		refetchOnMount: "always",
		refetchInterval: options?.refetchIntervalMs === false ? false : options?.refetchIntervalMs,
	}) as UseQueryResult<DailyLivenessStatus>
}

export function useStartDailyLivenessMutation(): UseMutationResult<
	StartDailyLivenessResult,
	Error,
	{ returnPath?: string }
> {
	const queryClient = useQueryClient()
	return useMutation({
		...api.session.startDailyLiveness.mutationOptions({
			onSuccess: (result: { alreadyVerified?: boolean }) => {
				if (result?.alreadyVerified) {
					invalidateDailyLivenessCaches(queryClient)
				}
			},
		}),
	}) as UseMutationResult<StartDailyLivenessResult, Error, { returnPath?: string }>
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
