import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EnpDocumentTypeOverview,
	MaintenanceWindow,
	SessionBootstrap,
	UserProfile,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { authProfileShouldPreferIncoming } from "@/features/dashboard/lib/auth-profile-cache"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useAuthProfileMeQuery(initialProfile?: UserProfile | null) {
	const queryClient = useQueryClient()
	const queryOptions = api.authProfile.me.queryOptions({
		staleTime: 60 * 1000,
	}) as { queryKey: unknown[] }

	React.useEffect(() => {
		if (!initialProfile) return
		const cached = queryClient.getQueryData<UserProfile>(queryOptions.queryKey)
		if (authProfileShouldPreferIncoming(cached, initialProfile)) {
			queryClient.setQueryData(queryOptions.queryKey, initialProfile)
		}
		// Seed only when the SSR/profile payload changes — not when queryOptions()
		// allocates a new queryKey array on every render.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- queryKey identity is unstable
	}, [initialProfile, queryClient])

	return useQuery<UserProfile>({
		...queryOptions,
		...(initialProfile !== null && initialProfile !== undefined
			? { initialData: initialProfile }
			: {}),
	})
}

export function useSessionBootstrapQuery(initialBootstrap?: SessionBootstrap | null) {
	return useQuery<SessionBootstrap>({
		...api.authProfile.bootstrap.queryOptions({
			staleTime: 60 * 1000,
		}),
		...(initialBootstrap !== null && initialBootstrap !== undefined
			? { initialData: initialBootstrap }
			: {}),
	})
}

export function useMaintenanceNoticesQuery() {
	return useQuery<MaintenanceWindow[]>({
		...api.maintenance.listForUser.queryOptions({
			input: {},
			staleTime: 0,
			refetchOnWindowFocus: true,
		}),
	})
}

export function useEnpDocumentTypeOverviewQuery(enabled = true) {
	return useQuery<EnpDocumentTypeOverview>({
		...api.appointment.getDocumentTypeOverview.queryOptions({
			input: {},
			staleTime: 30 * 1000,
		}),
		enabled,
		refetchOnWindowFocus: true,
	})
}
