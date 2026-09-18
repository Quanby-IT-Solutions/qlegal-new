import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function invalidatePartyDailyLivenessCaches(queryClient: ReturnType<typeof useQueryClient>) {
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

export function useSessionLivenessStatusQuery(
	appointmentId: string | undefined,
	guestInviteToken?: string | null,
	options?: { refetchIntervalMs?: number | false; staleTime?: number }
) {
	return useQuery({
		...api.session.getSessionLivenessStatus.queryOptions({
			input: {
				appointmentId: appointmentId ?? "__none__",
				...(guestInviteToken ? { guestInviteToken } : {}),
			},
		}),
		enabled: Boolean(appointmentId),
		staleTime: options?.staleTime ?? 5 * 1000,
		refetchOnMount: "always",
		refetchInterval: options?.refetchIntervalMs === false ? false : options?.refetchIntervalMs,
	})
}

export function useStartHostedLivenessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		...api.session.startHostedLiveness.mutationOptions({
			onSuccess: (
				result: { alreadyVerified?: boolean },
				variables: { guestInviteToken?: string }
			) => {
				if (result?.alreadyVerified && !variables?.guestInviteToken) {
					invalidatePartyDailyLivenessCaches(queryClient)
				}
			},
		}),
	})
}

export function useCompleteSessionLivenessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		...api.session.completeSessionLiveness.mutationOptions({
			onSuccess: (_result: unknown, variables: { guestInviteToken?: string }) => {
				if (!variables?.guestInviteToken) {
					invalidatePartyDailyLivenessCaches(queryClient)
				}
			},
		}),
	})
}
