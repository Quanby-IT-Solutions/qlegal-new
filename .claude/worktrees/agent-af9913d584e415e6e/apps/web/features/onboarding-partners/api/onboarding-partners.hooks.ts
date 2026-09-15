import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateOnboardingPartner,
	OnboardingPartner,
	OnboardingPartnerPublic,
	OnboardingPartnerResolve,
	OnboardingPartnerVolumeRow,
	UpdateOnboardingPartner,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type OnboardingPartnersClient = {
	onboardingPartners: {
		adminCreate: (input: CreateOnboardingPartner) => Promise<OnboardingPartner>
		adminUpdate: (input: UpdateOnboardingPartner) => Promise<OnboardingPartner>
		adminRotateToken: (input: { id: string }) => Promise<OnboardingPartner>
	}
}

const partnersClient = orpcClient as OnboardingPartnersClient

export function useActiveOnboardingPartnersQuery() {
	return useQuery<{ items: OnboardingPartnerPublic[] }>({
		...api.onboardingPartners.listActive.queryOptions({
			staleTime: 5 * 60 * 1000,
		}),
	})
}

export function useResolveOnboardingPartnerQuery(token: string | null) {
	return useQuery<OnboardingPartnerResolve>({
		...api.onboardingPartners.resolve.queryOptions({
			input: { token: token ?? "" },
			staleTime: 60 * 1000,
			enabled: Boolean(token?.trim()),
		}),
	})
}

export function useAdminOnboardingPartnersQuery(enabled = true) {
	return useQuery<OnboardingPartner[]>({
		...api.onboardingPartners.adminList.queryOptions({
			staleTime: 30 * 1000,
			enabled,
		}),
	})
}

export function useAdminOnboardingPartnerVolumeQuery(enabled = true) {
	return useQuery<{ items: OnboardingPartnerVolumeRow[] }>({
		...api.onboardingPartners.adminVolume.queryOptions({
			staleTime: 30 * 1000,
			enabled,
		}),
	})
}

export function useCreateOnboardingPartnerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: CreateOnboardingPartner) =>
			partnersClient.onboardingPartners.adminCreate(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.onboardingPartners.key() })
		},
	})
}

export function useUpdateOnboardingPartnerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: UpdateOnboardingPartner) =>
			partnersClient.onboardingPartners.adminUpdate(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.onboardingPartners.key() })
		},
	})
}

export function useRotateOnboardingPartnerTokenMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: string }) =>
			partnersClient.onboardingPartners.adminRotateToken(input),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: api.onboardingPartners.key() })
		},
	})
}
