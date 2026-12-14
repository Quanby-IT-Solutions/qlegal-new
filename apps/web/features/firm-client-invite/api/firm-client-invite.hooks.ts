import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	FirmClientInviteAccept,
	FirmClientInviteAcceptResult,
	FirmClientInviteResolve,
	FirmClientJoinLink,
	FirmClientLeaveOrganizationResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useFirmClientJoinLinkQuery(enabled: boolean) {
	return useQuery<FirmClientJoinLink>({
		...api.firmClientInvite.ensureJoinLink.queryOptions({
			staleTime: 5 * 60 * 1000,
			enabled,
		}),
	})
}

export function useFirmClientInviteResolveQuery(token: string | null) {
	return useQuery<FirmClientInviteResolve>({
		...api.firmClientInvite.resolve.queryOptions({
			input: { token: token ?? "" },
			staleTime: 60 * 1000,
			enabled: Boolean(token?.trim()),
		}),
	})
}

export function useAcceptFirmClientInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: FirmClientInviteAccept) =>
			(
				orpcClient as {
					firmClientInvite: {
						accept: (input: FirmClientInviteAccept) => Promise<FirmClientInviteAcceptResult>
					}
				}
			).firmClientInvite.accept(input),
		onSuccess: async () => {
			// Drop both me + bootstrap so the next dashboard paint does not keep Personal
			// workspace / missing firm sidebar from the pre-join cache.
			await queryClient.invalidateQueries({
				queryKey: api.authProfile.key(),
			})
		},
	})
}

export function useLeaveFirmOrganizationMutation() {
	const queryClient = useQueryClient()
	return useMutation<FirmClientLeaveOrganizationResult, Error, void>({
		...api.firmClientInvite.leaveOrganization.mutationOptions({
			onSuccess: () => {
				void queryClient.invalidateQueries({
					queryKey: api.authProfile.me.queryOptions().queryKey,
				})
				void queryClient.invalidateQueries({
					queryKey: api.authProfile.bootstrap.queryOptions().queryKey,
				})
			},
		}),
	})
}
