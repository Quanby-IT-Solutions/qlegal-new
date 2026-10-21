"use client"

import { useQuery } from "@tanstack/react-query"

import type { DoconchainCreditUsageResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminDoconchainCreditUsageQuery(month: string = "all") {
	return useQuery<DoconchainCreditUsageResult>({
		...api.doconchainCreditUsage.listForAdmin.queryOptions({
			input: { month },
			staleTime: 60 * 1000,
		}),
	})
}
