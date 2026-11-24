"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { PartnerConnection, PartnerLinkApproval, PartnerLinkConsent } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Shared OpenAPI client loses router inference; hooks retain contract types.
const api = orpc as any

export function useDmsLinkConsent(id: string) {
	return useQuery<PartnerLinkConsent>({
		...api.partnerLinkConsent.get.queryOptions({ input: { id } }),
		retry: false,
		staleTime: 0,
		refetchInterval: query =>
			["pending", "approved"].includes(query.state.data?.status ?? "") ? 5_000 : false,
	})
}

export function useApproveDmsLink() {
	const client = useQueryClient()
	return useMutation<PartnerLinkApproval, Error, { id: string }>(
		api.partnerLinkConsent.approve.mutationOptions({
			retry: false,
			gcTime: 0,
			onSuccess: () => client.invalidateQueries({ queryKey: api.partnerLinkConsent.get.key() }),
		})
	)
}

export function useRejectDmsLink() {
	const client = useQueryClient()
	return useMutation<{ ok: true }, Error, { id: string }>(
		api.partnerLinkConsent.reject.mutationOptions({
			retry: false,
			onSuccess: () => client.invalidateQueries({ queryKey: api.partnerLinkConsent.get.key() }),
		})
	)
}

export function useDmsConnections() {
	return useQuery<{ items: PartnerConnection[] }>(
		api.partnerLinkConsent.list.queryOptions({ staleTime: 0, retry: false })
	)
}

export function useRevokeDmsConnection() {
	const client = useQueryClient()
	return useMutation<{ ok: true }, Error, { id: string }>(
		api.partnerLinkConsent.revoke.mutationOptions({
			retry: false,
			onSuccess: () => client.invalidateQueries({ queryKey: api.partnerLinkConsent.list.key() }),
		})
	)
}
