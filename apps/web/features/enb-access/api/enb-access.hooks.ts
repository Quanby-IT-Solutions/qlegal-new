import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EnbAccessRequest,
	EnbEntryLookupResult,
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
			enabled,
			staleTime: 30 * 1000,
		}),
	})
}

export function useLookupEnbEntryMutation() {
	return useMutation({
		mutationFn: async (input: LookupEnbEntryForAccess) =>
			(
				orpcClient as {
					enbAccess: {
						lookupEntry: (input: LookupEnbEntryForAccess) => Promise<EnbEntryLookupResult>
					}
				}
			).enbAccess.lookupEntry(input),
	})
}

export function useSubmitVirtualEnbAccessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SubmitVirtualEnbAccessRequest) =>
			(
				orpcClient as {
					enbAccess: {
						submitVirtualRequest: (
							input: SubmitVirtualEnbAccessRequest
						) => Promise<EnbAccessRequest>
					}
				}
			).enbAccess.submitVirtualRequest(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
			await queryClient.invalidateQueries({
				queryKey: api.registry.listEnbAccessRequests.key(),
			})
		},
	})
}

export function useViewGrantedEnbQuery(
	requestId: string | null,
	page: number,
	pageSize = 10
) {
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
