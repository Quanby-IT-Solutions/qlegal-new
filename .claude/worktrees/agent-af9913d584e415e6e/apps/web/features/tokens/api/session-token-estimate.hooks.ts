"use client"

import { useQuery } from "@tanstack/react-query"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const tokensApi = () => (orpcClient as any).tokens

export function sessionTokenChargePreviewQueryKey(appointmentId: string): unknown[] {
	return ["tokens", "session-charge-preview", appointmentId]
}

export function documentReviewTokenEstimateQueryKey(reviewRequestId: string): unknown[] {
	return ["tokens", "review-request-estimate", reviewRequestId]
}

export function useSessionTokenChargePreviewQuery(
	appointmentId: string | null | undefined,
	opts?: { enabled?: boolean }
) {
	const id = appointmentId?.trim() || ""
	return useQuery({
		queryKey: sessionTokenChargePreviewQueryKey(id),
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 30_000,
		queryFn: async () =>
			tokensApi().getSessionChargePreview({
				appointmentId: id,
			}) as Promise<SessionTokenChargePreview>,
	})
}

export function useDocumentReviewTokenEstimateQuery(
	reviewRequestId: string | null | undefined,
	opts?: { enabled?: boolean }
) {
	const id = reviewRequestId?.trim() || ""
	return useQuery({
		queryKey: documentReviewTokenEstimateQueryKey(id),
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: 30_000,
		queryFn: async () =>
			tokensApi().getDocumentReviewTokenEstimate({
				reviewRequestId: id,
			}) as Promise<SessionTokenChargePreview>,
	})
}
