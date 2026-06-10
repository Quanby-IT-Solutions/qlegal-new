"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CommissionHearing,
	CommissionHearingChatMessage,
	CommissionHearingId,
	CommissionHearingJoinToken,
	CommissionHearingLobbyCheckInput,
	CommissionHearingLobbyCheckResult,
	InviteCommissionApplicant,
	InviteCommissionApplicantResult,
	SendCommissionHearingChat,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function invalidateCommissionHearing(
	queryClient: ReturnType<typeof useQueryClient>,
	hearingRoomId: string
) {
	void queryClient.invalidateQueries({
		queryKey: api.commissionHearing.get.key({ input: { id: hearingRoomId } }),
	})
	void queryClient.invalidateQueries({
		queryKey: api.commissionHearing.listForEna.key(),
	})
	void queryClient.invalidateQueries({
		queryKey: api.commissionHearing.listMine.key(),
	})
}

export function useCommissionHearingQuery(id: string | null | undefined) {
	return useQuery<CommissionHearing>({
		...api.commissionHearing.get.queryOptions({
			input: { id: id ?? "__skip__" },
		}),
		enabled: Boolean(id),
		staleTime: 10 * 1000,
	})
}

export function useEnaHearingQueueQuery() {
	return useQuery<CommissionHearing[]>({
		...api.commissionHearing.listForEna.queryOptions(),
		staleTime: 30 * 1000,
	})
}

export function useCommissionHearingLobbyCheckMutation() {
	return useMutation<
		CommissionHearingLobbyCheckResult,
		Error,
		CommissionHearingLobbyCheckInput
	>({
		...api.commissionHearing.lobbyCheck.mutationOptions(),
	})
}

export function useIssueHearingJoinTokenMutation() {
	return useMutation<CommissionHearingJoinToken, Error, CommissionHearingId>({
		...api.commissionHearing.issueJoinToken.mutationOptions(),
	})
}

export function useOpenHearingMutation() {
	const queryClient = useQueryClient()

	return useMutation<CommissionHearing, Error, CommissionHearingId>({
		...api.commissionHearing.openSession.mutationOptions(),
		onSuccess: data => {
			invalidateCommissionHearing(queryClient, data.id)
		},
	})
}

export function useEndHearingMutation() {
	const queryClient = useQueryClient()

	return useMutation<CommissionHearing, Error, CommissionHearingId>({
		...api.commissionHearing.endSession.mutationOptions(),
		onSuccess: data => {
			invalidateCommissionHearing(queryClient, data.id)
		},
	})
}

export function useInviteApplicantMutation() {
	const queryClient = useQueryClient()

	return useMutation<InviteCommissionApplicantResult, Error, InviteCommissionApplicant>({
		...api.commissionHearing.inviteApplicant.mutationOptions(),
		onSuccess: (_data, variables) => {
			invalidateCommissionHearing(queryClient, variables.id)
		},
	})
}

export function useHearingChatQuery(id: string | null | undefined) {
	return useQuery<CommissionHearingChatMessage[]>({
		...api.commissionHearing.listChat.queryOptions({
			input: { id: id ?? "__skip__" },
		}),
		enabled: Boolean(id),
		staleTime: 5 * 1000,
	})
}

export function useSendHearingChatMutation() {
	const queryClient = useQueryClient()

	return useMutation<CommissionHearingChatMessage, Error, SendCommissionHearingChat>({
		...api.commissionHearing.sendChat.mutationOptions(),
		onSuccess: (_data, variables) => {
			void queryClient.invalidateQueries({
				queryKey: api.commissionHearing.listChat.key({ input: { id: variables.id } }),
			})
		},
	})
}
