"use client"

import { useQuery } from "@tanstack/react-query"

import type { AdminTicketAnalyticsInput, AdminTicketAnalyticsResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminTicketAnalyticsQuery(input: AdminTicketAnalyticsInput, enabled = true) {
	return useQuery<AdminTicketAnalyticsResult>({
		...api.admin.ticketAnalytics.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
		enabled,
	})
}
