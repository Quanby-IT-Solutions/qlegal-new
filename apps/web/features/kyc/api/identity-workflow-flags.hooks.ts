import { useQuery } from "@tanstack/react-query"

import type { IdentityLatestWorkflowFlags } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useIdentityLatestWorkflowFlagsQuery(enabled = true) {
	return useQuery<IdentityLatestWorkflowFlags>({
		...api.authProfile.identityLatestWorkflowFlags.queryOptions({
			staleTime: 30 * 1000,
		}),
		enabled,
		refetchOnWindowFocus: false,
	})
}
