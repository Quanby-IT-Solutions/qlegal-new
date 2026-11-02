"use client"

import { useQuery } from "@tanstack/react-query"

import type { LiveFacilityAnalytics } from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap until contracts are rebuilt
const homeApi = () => (orpcClient as any).home

export function useLiveFacilityAnalyticsQuery() {
	return useQuery<LiveFacilityAnalytics>({
		queryKey: ["home", "live-analytics"],
		queryFn: () => homeApi().getLiveAnalytics({}),
		refetchInterval: 20_000,
		staleTime: 15_000,
	})
}
