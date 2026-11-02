"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CreateSecretaryDocumentReviewInput,
	CreateSecretaryReassignmentProposalInput,
	GetMyEnpAvailabilityResult,
	SecretaryAssignedEnp,
	SecretaryCancelledAppointment,
	SecretaryFirmClient,
	SecretaryOverview,
	SecretaryReassignmentCandidate,
	SecretaryScopedFilterInput,
	SecretaryScopedListInput,
	UpdateMyEnpAvailability,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useSecretaryAssignedEnpsQuery() {
	return useQuery<SecretaryAssignedEnp[]>({
		...api.secretary.assignedEnps.queryOptions({
			staleTime: 60 * 1000,
		}),
	})
}

export function useSecretaryOverviewQuery(input: SecretaryScopedFilterInput) {
	return useQuery<SecretaryOverview>({
		...api.secretary.overview.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
	})
}

export function useSecretaryAppointmentsQuery(
	input: SecretaryScopedListInput,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.secretary.appointments.queryOptions({
			input,
			staleTime: 20 * 1000,
		}),
		enabled: options?.enabled ?? true,
	})
}

export function useSecretaryCancelledAppointmentsQuery(
	input: SecretaryScopedListInput,
	options?: { enabled?: boolean }
) {
	return useQuery<{
		items: SecretaryCancelledAppointment[]
		total: number
		limit: number
		offset: number
	}>({
		...api.secretary.cancelledAppointments.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
		enabled: options?.enabled ?? true,
	})
}

export function useSecretaryAppointmentReassignmentsQuery(
	input: SecretaryScopedListInput,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.secretary.appointmentReassignments.queryOptions({ input }),
		staleTime: 15 * 1000,
		enabled: options?.enabled ?? true,
	})
}

export function useSecretaryReassignmentCandidatesQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<SecretaryReassignmentCandidate[]>({
		...api.secretary.reassignmentCandidates.queryOptions({
			input: { appointmentId: appointmentId ?? "__none__" },
			staleTime: 30 * 1000,
		}),
		enabled: Boolean(appointmentId) && (options?.enabled ?? true),
	})
}

export function useCreateSecretaryReassignmentProposalMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateSecretaryReassignmentProposalInput) =>
			(orpcClient as any).secretary.createReassignmentProposal(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.secretary.key() })
		},
	})
}

export function useFinalizeSecretaryCancellationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { appointmentId: string; reason?: string }) =>
			(orpcClient as any).secretary.finalizeCancellation(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.secretary.key() })
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useSecretaryDocumentReviewsQuery(
	input: SecretaryScopedListInput,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.secretary.documentReviews.queryOptions({
			input,
			staleTime: 20 * 1000,
		}),
		enabled: options?.enabled ?? true,
	})
}

export function useSecretaryFirmClientsQuery(
	input: { q?: string; limit?: number } = {},
	options?: { enabled?: boolean }
) {
	return useQuery<SecretaryFirmClient[]>({
		...api.secretary.firmClients.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
		enabled: options?.enabled ?? true,
	})
}

export function useCreateSecretaryDocumentReviewMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateSecretaryDocumentReviewInput) =>
			(orpcClient as any).secretary.createDocumentReview(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.secretary.key() })
		},
	})
}

export function useSecretaryQuicksignProjectsQuery(
	input: SecretaryScopedListInput,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.secretary.quicksignProjects.queryOptions({
			input,
			staleTime: 20 * 1000,
		}),
		enabled: options?.enabled ?? true,
	})
}

export function useSecretaryEnbAccessRequestsQuery(input: SecretaryScopedListInput) {
	return useQuery({
		...api.secretary.enbAccessRequests.queryOptions({
			input,
			staleTime: 20 * 1000,
		}),
	})
}

export function useSecretaryRegistryActsQuery(input: SecretaryScopedListInput) {
	return useQuery({
		...api.secretary.registryActs.queryOptions({
			input,
			staleTime: 20 * 1000,
		}),
	})
}

export function useSecretaryReportsQuery(input: SecretaryScopedFilterInput) {
	return useQuery({
		...api.secretary.reports.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
	})
}

export function useSecretaryEnpAvailabilityQuery(input: {
	enpUserId: string
	fromDate: string
	toDate: string
}) {
	return useQuery<GetMyEnpAvailabilityResult>({
		...api.secretary.enpAvailability.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
		enabled: Boolean(input.enpUserId && input.fromDate && input.toDate),
	})
}

export function useUpdateSecretaryEnpAvailabilityMutation(enpUserId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateMyEnpAvailability) =>
			(orpcClient as any).secretary.updateEnpAvailability({
				...input,
				enpUserId,
			}) as Promise<GetMyEnpAvailabilityResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.secretary.enpAvailability.key() })
			await queryClient.invalidateQueries({
				queryKey: ["appointments", "enp-open-slots", enpUserId],
			})
		},
	})
}
