"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	ListEnpReviewsResult,
	ListMyPendingEnpReviewsResult,
	MyEnpReview,
	SubmitEnpReviewInput,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const enpReviewsApi = () => (orpcClient as any).enpReviews
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export const ENP_REVIEWS_KEY = ["enp-reviews"] as const

const pendingKey = [...ENP_REVIEWS_KEY, "pending"] as const
const mineKey = (appointmentId: string) => [...ENP_REVIEWS_KEY, "mine", appointmentId] as const
const forEnpKey = (enpUserId: string, limit: number) =>
	[...ENP_REVIEWS_KEY, "enp", enpUserId, limit] as const

export function useMyPendingEnpReviews(opts?: { enabled?: boolean }) {
	return useQuery({
		queryKey: pendingKey,
		queryFn: async () =>
			enpReviewsApi().listMyPending({}) as Promise<ListMyPendingEnpReviewsResult>,
		enabled: opts?.enabled ?? true,
		staleTime: 30 * 1000,
	})
}

/** Rating state for one appointment, derived from the shared pending list (one request for all cards). */
export function useEnpReviewStatus(
	appointmentId: string,
	opts?: { enabled?: boolean }
): { canRate: boolean; ratedValue: number | null } {
	const { data } = useMyPendingEnpReviews(opts)
	const canRate = data?.items.some(item => item.appointmentId === appointmentId) ?? false
	const ratedValue = data?.rated.find(item => item.appointmentId === appointmentId)?.rating ?? null
	return { canRate, ratedValue }
}

export function useMyEnpReview(
	appointmentId: string | null | undefined,
	opts?: { enabled?: boolean }
) {
	const id = appointmentId?.trim() ?? ""
	return useQuery({
		queryKey: mineKey(id),
		queryFn: async () =>
			enpReviewsApi().getMine({ appointmentId: id }) as Promise<MyEnpReview | null>,
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 60 * 1000,
	})
}

export function useEnpReviews(
	enpUserId: string | null | undefined,
	opts?: { limit?: number; enabled?: boolean }
) {
	const id = enpUserId?.trim() ?? ""
	const limit = opts?.limit ?? 10
	return useQuery({
		queryKey: forEnpKey(id, limit),
		queryFn: async () =>
			enpReviewsApi().listForEnp({ enpUserId: id, limit }) as Promise<ListEnpReviewsResult>,
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 60 * 1000,
	})
}

export function useSubmitEnpReview() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SubmitEnpReviewInput) =>
			enpReviewsApi().submit(input) as Promise<MyEnpReview>,
		onSuccess: async review => {
			queryClient.setQueryData(mineKey(review.appointmentId), review)
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ENP_REVIEWS_KEY }),
				queryClient.invalidateQueries({ queryKey: api.appointment.searchDirectory.key() }),
			])
		},
	})
}
