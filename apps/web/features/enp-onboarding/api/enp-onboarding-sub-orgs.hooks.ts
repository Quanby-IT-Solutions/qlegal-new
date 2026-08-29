import { useQuery } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useEnpOnboardingSubOrgsQuery() {
	return useQuery<{ items: Array<{ id: string; name: string }> }>({
		...api.authProfile.listEnpOnboardingSubOrgs.queryOptions({
			staleTime: 5 * 60 * 1000,
		}),
	})
}
