import { useQuery } from "@tanstack/react-query"

import type { LivekitUsageAdminListResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminLivekitUsageQuery(month: string = "all") {
	return useQuery<LivekitUsageAdminListResult>({
		...api.livekitUsage.listForAdmin.queryOptions({
			input: { month },
			staleTime: 60 * 1000,
		}),
	})
}
