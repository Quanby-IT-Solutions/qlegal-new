import { useQuery } from "@tanstack/react-query"

import type { MaintenanceWindow, UserProfile } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useAuthProfileMeQuery(initialProfile?: UserProfile | null) {
	return useQuery({
		...api.authProfile.me.queryOptions({
			staleTime: 60 * 1000,
		}),
		...(initialProfile !== null && initialProfile !== undefined
			? { initialData: initialProfile }
			: {}),
	})
}

export function useMaintenanceNoticesQuery(lookaheadDays = 14) {
	return useQuery<MaintenanceWindow[]>({
		...api.maintenance.listForUser.queryOptions({
			input: { lookaheadDays },
			staleTime: 60 * 1000,
		}),
	})
}
