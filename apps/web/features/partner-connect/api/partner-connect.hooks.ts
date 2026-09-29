"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	PartnerConnectApproveInput,
	PartnerConnectApproveResult,
	PartnerConnectAuthorizeInput,
	PartnerConnectAuthorizeResult,
	PartnerConnectLink,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function usePartnerConnectAuthorizeQuery(input: PartnerConnectAuthorizeInput | null) {
	return useQuery<PartnerConnectAuthorizeResult>({
		...api.partnerConnect.authorize.queryOptions({ input: input ?? undefined }),
		enabled: Boolean(input),
		retry: false,
		staleTime: 0,
	})
}

export function usePartnerConnectApproveMutation() {
	return useMutation<PartnerConnectApproveResult, Error, PartnerConnectApproveInput>(
		api.partnerConnect.approve.mutationOptions()
	)
}

export function usePartnerConnectLinksQuery() {
	return useQuery<{ items: PartnerConnectLink[] }>(api.partnerConnect.listLinks.queryOptions())
}

export function useRevokePartnerConnectLinkMutation() {
	const queryClient = useQueryClient()
	return useMutation<{ ok: true }, Error, { id: string }>(
		api.partnerConnect.revokeLink.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: api.partnerConnect.listLinks.key() }),
		})
	)
}
