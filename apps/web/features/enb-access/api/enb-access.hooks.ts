import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EnbAccessRequest,
	EnbEntryLookupResult,
	GrantedEnbScopedEntry,
	LookupEnbEntryForAccess,
	SubmitVirtualEnbAccessRequest,
	ViewGrantedEnbResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useEnbAccessMyRequestsQuery(enabled = true) {
	return useQuery<EnbAccessRequest[]>({
		...api.enbAccess.listMyRequests.queryOptions({
			staleTime: 0,
			refetchOnWindowFocus: true,
			refetchOnMount: "always",
		}),
		enabled,
	})
}

export function useLookupEnbEntryMutation() {
	return useMutation({
		mutationFn: async (input: LookupEnbEntryForAccess) => {
			const result = await (orpcClient as any).enbAccess.lookupEntry(input)
			return result as EnbEntryLookupResult
		},
	})
}

export function useSubmitVirtualEnbAccessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SubmitVirtualEnbAccessRequest) => {
			const result = await (orpcClient as any).enbAccess.submitVirtualRequest(input)
			return result as EnbAccessRequest
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
			await queryClient.invalidateQueries({
				queryKey: api.registry.listEnbAccessRequests.key(),
			})
		},
	})
}

export function useViewGrantedEnbEntryMutation() {
	return useMutation({
		mutationFn: async (requestId: string) => {
			const result = await (orpcClient as any).enbAccess.viewGrantedEntry({ requestId })
			return result as GrantedEnbScopedEntry
		},
	})
}

export function useViewGrantedEnbQuery(requestId: string | null, page: number, pageSize = 10) {
	return useQuery<ViewGrantedEnbResult>({
		...api.enbAccess.viewGrantedEnb.queryOptions({
			input: {
				requestId: requestId ?? "",
				limit: pageSize,
				offset: (page - 1) * pageSize,
			},
			enabled: Boolean(requestId),
			staleTime: 30 * 1000,
		}),
	})
}
