"use client"

import { useCallback } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import type { AvailableDocument } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function windowStillLive(rows: AvailableDocument[]): boolean {
	const now = Date.now()
	return rows.some(row => {
		if (!row.offersOpenUntil) return false
		const until = Date.parse(row.offersOpenUntil)
		return Number.isFinite(until) && until > now
	})
}

export function useAvailableDocumentsQuery() {
	return useQuery<AvailableDocument[]>({
		...api.documentReviewRequest.listAvailableDocuments.queryOptions({
			staleTime: 5 * 1000,
			refetchIntervalInBackground: false,
			refetchOnWindowFocus: true,
		}),
		refetchInterval: query => {
			if (query.state.error) return false
			return windowStillLive(query.state.data ?? []) ? 3_000 : 20_000
		},
	})
}

export function useInvalidateAvailableDocuments() {
	const queryClient = useQueryClient()
	return useCallback(() => {
		void queryClient.invalidateQueries({
			queryKey: api.documentReviewRequest.listAvailableDocuments.key(),
		})
	}, [queryClient])
}
