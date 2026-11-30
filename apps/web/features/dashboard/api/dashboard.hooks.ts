import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EnpDocumentTypeOverview,
	MaintenanceWindow,
	SessionBootstrap,
	SwitchWorkspace,
	UserProfile,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { emitPresencePing } from "@/services/ws/ws-client"
import { authProfileShouldPreferIncoming } from "@/features/dashboard/lib/auth-profile-cache"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- imperative client for typed mutation inputs
const rpc = orpcClient as any

export function syncAuthProfileCaches(
	queryClient: ReturnType<typeof useQueryClient>,
	profile: UserProfile
) {
	const meKey = api.authProfile.me.queryOptions({}).queryKey as unknown[]
	const bootstrapKey = api.authProfile.bootstrap.queryOptions({}).queryKey as unknown[]
	queryClient.setQueryData(meKey, profile)
	queryClient.setQueryData(bootstrapKey, (previous: SessionBootstrap | undefined) =>
		previous
			? {
					...previous,
					name: profile.name,
					identityStatus: profile.identityStatus,
				}
			: previous
	)
}

export function useAuthProfileMeQuery(
	initialProfile?: UserProfile | null,
	options?: { enabled?: boolean }
) {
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
	}, [initialProfile, queryClient, queryOptions.queryKey])

	return useQuery<UserProfile>({
		...queryOptions,
		...(initialProfile !== null && initialProfile !== undefined
			? { initialData: initialProfile }
			: {}),
		...(options?.enabled === undefined ? {} : { enabled: options.enabled }),
	})
}

export function useSessionBootstrapQuery(initialBootstrap?: SessionBootstrap | null) {
	const queryClient = useQueryClient()
	const queryOptions = api.authProfile.bootstrap.queryOptions({
		staleTime: 60 * 1000,
	}) as { queryKey: unknown[] }

	React.useEffect(() => {
		if (!initialBootstrap) return
		const cached = queryClient.getQueryData<SessionBootstrap>(queryOptions.queryKey)
		if (authProfileShouldPreferIncoming(cached, initialBootstrap)) {
			queryClient.setQueryData(queryOptions.queryKey, initialBootstrap)
		}
	}, [initialBootstrap, queryClient, queryOptions.queryKey])

	return useQuery<SessionBootstrap>({
		...queryOptions,
		...(initialBootstrap !== null && initialBootstrap !== undefined
			? { initialData: initialBootstrap }
			: {}),
	})
}

export function useSwitchWorkspaceMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: SwitchWorkspace) =>
			rpc.authProfile.switchWorkspace(input) as Promise<UserProfile>,
		onSuccess: (profile: UserProfile) => {
			syncAuthProfileCaches(queryClient, profile)
			const bootstrapKey = api.authProfile.bootstrap.queryOptions({}).queryKey as unknown[]
			queryClient.setQueryData(bootstrapKey, (prev: SessionBootstrap | undefined) =>
				prev
					? {
							...prev,
							activeContext: profile.activeContext,
							availableContexts: profile.availableContexts,
							firmBranding: profile.firmBranding,
						}
					: prev
			)
			// Notarize / Appointments lists are workspace-scoped — drop stale caches.
			void queryClient.invalidateQueries({ queryKey: api.appointment.key() })
			void queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() })
			// Qredit balances include shared free pool; refresh after Personal ↔ Firm switch.
			void queryClient.invalidateQueries({ queryKey: ["tokens"] })
			emitPresencePing()
		},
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
