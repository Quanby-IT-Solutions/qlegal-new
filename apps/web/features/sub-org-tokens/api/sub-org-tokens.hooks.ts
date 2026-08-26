"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreditSubOrgTokensResult,
	EnpTokenGrantRequest,
	ListEnpTokenGrantRequestsResult,
	ListSubOrgTokenAllocationsResult,
	ListSubOrgTokenMembersResult,
	SubOrgTokenAllocationRequest,
	SubOrgTokenGrantResult,
	SubOrgTokenPool,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = () => (orpcClient as any).subOrgTokens

export const subOrgTokenPoolQueryKey = ["sub-org-tokens", "pool"] as const
export const subOrgTokenAllocationsQueryKey = ["sub-org-tokens", "allocations"] as const
export const subOrgTokenGrantsQueryKey = ["sub-org-tokens", "grants"] as const
export const subOrgTokenMembersQueryKey = ["sub-org-tokens", "members"] as const
export const myEnpGrantRequestsQueryKey = ["sub-org-tokens", "enp-requests"] as const

export function useSubOrgTokenPoolQuery(enabled = true) {
	return useQuery<SubOrgTokenPool>({
		queryKey: subOrgTokenPoolQueryKey,
		queryFn: () => api().getPool() as Promise<SubOrgTokenPool>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useSubOrgTokenAllocationsQuery(enabled = true) {
	return useQuery<ListSubOrgTokenAllocationsResult>({
		queryKey: subOrgTokenAllocationsQueryKey,
		queryFn: () =>
			api().listAllocations({ limit: 100 }) as Promise<ListSubOrgTokenAllocationsResult>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useApproveSubOrgTokenAllocationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string }) =>
			api().approveAllocation(input) as Promise<SubOrgTokenAllocationRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenAllocationsQueryKey })
			void queryClient.invalidateQueries({ queryKey: ["warehouse-tokens", "platform"] })
		},
	})
}

export function useRejectSubOrgTokenAllocationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string; reason?: string }) =>
			api().rejectAllocation(input) as Promise<SubOrgTokenAllocationRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: subOrgTokenAllocationsQueryKey }),
	})
}

export function useCreditSubOrgTokensMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { subOrgId: string; tokens: number }) =>
			api().creditSubOrgTokens(input) as Promise<CreditSubOrgTokensResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenAllocationsQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			void queryClient.invalidateQueries({ queryKey: ["warehouse-tokens", "platform"] })
		},
	})
}

export function useSubOrgTokenGrantQueueQuery(enabled = true) {
	return useQuery<ListEnpTokenGrantRequestsResult>({
		queryKey: subOrgTokenGrantsQueryKey,
		queryFn: () => api().listGrantQueue() as Promise<ListEnpTokenGrantRequestsResult>,
		enabled,
		staleTime: 10 * 1000,
	})
}

export function useSubOrgTokenMembersQuery(enabled = true) {
	return useQuery<ListSubOrgTokenMembersResult>({
		queryKey: subOrgTokenMembersQueryKey,
		queryFn: () => api().listMembers() as Promise<ListSubOrgTokenMembersResult>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useApproveEnpTokenGrantMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string }) =>
			api().approveGrant(input) as Promise<SubOrgTokenGrantResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenGrantsQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenMembersQueryKey })
		},
	})
}

export function useRejectEnpTokenGrantMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string; reason?: string }) =>
			api().rejectGrant(input) as Promise<EnpTokenGrantRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: subOrgTokenGrantsQueryKey }),
	})
}

export function useDirectEnpTokenGrantMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { enpUserId: string; tokens: number }) =>
			api().directGrant(input) as Promise<SubOrgTokenGrantResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: subOrgTokenPoolQueryKey })
			void queryClient.invalidateQueries({ queryKey: subOrgTokenMembersQueryKey })
		},
	})
}

export function useMyEnpGrantRequestsQuery(enabled = true) {
	return useQuery<ListEnpTokenGrantRequestsResult>({
		queryKey: myEnpGrantRequestsQueryKey,
		queryFn: () => api().listMyEnpGrantRequests() as Promise<ListEnpTokenGrantRequestsResult>,
		enabled,
		staleTime: 10 * 1000,
	})
}

export function useCreateEnpGrantRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestedTokens: number }) =>
			api().createEnpGrantRequest(input) as Promise<EnpTokenGrantRequest>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: myEnpGrantRequestsQueryKey }),
	})
}
