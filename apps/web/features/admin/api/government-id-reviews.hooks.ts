import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC client union does not expose nested routers to tsc
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- same inference gap as other admin hooks
const client = orpcClient as any

export type GovernmentIdReviewCase = {
	userId: string
	profileKind: "client" | "enp"
	name: string
	email: string
	governmentIdType: string | null
	governmentIdExpiryKind: "dated" | "none" | "unknown"
	latestHypervergeTxnId: string | null
	reviewStatus: "pending" | "approved" | "rejected" | null
}

export type DecideGovernmentIdReviewInput = {
	userId: string
	profileKind: "client" | "enp"
	decision: "approved" | "rejected"
	note: string
}

export function useGovernmentIdReviewsQuery() {
	return useQuery<GovernmentIdReviewCase[]>({
		...api.admin.listGovernmentIdReviews.queryOptions({ input: {} }),
	})
}

export function useDecideGovernmentIdReviewMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: DecideGovernmentIdReviewInput) =>
			client.admin.decideGovernmentIdReview(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listGovernmentIdReviews.key(),
			})
		},
	})
}
