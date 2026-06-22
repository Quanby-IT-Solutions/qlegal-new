import { useQuery } from "@tanstack/react-query"

import type { PublicMessageFilterTerm } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC TanStack utils inference gap.
const api = orpc as any

export function useFilterTerms() {
	return useQuery<PublicMessageFilterTerm[]>(
		api.message.getFilterTerms.queryOptions({
			staleTime: 5 * 60 * 1000,
		})
	)
}
