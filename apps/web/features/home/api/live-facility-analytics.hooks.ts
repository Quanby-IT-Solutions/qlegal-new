"use client"

import { useQuery } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

/** Presence is "online" for 3 minutes; refresh often enough to track that window. */
const LIVE_ANALYTICS_STALE_MS = 15_000
const LIVE_ANALYTICS_REFRESH_MS = 30_000

export function useLiveFacilityAnalyticsQuery() {
	return useQuery({
		...api.home.getLiveAnalytics.queryOptions({
			input: {},
			staleTime: LIVE_ANALYTICS_STALE_MS,
			refetchInterval: LIVE_ANALYTICS_REFRESH_MS,
		}),
	})
}
