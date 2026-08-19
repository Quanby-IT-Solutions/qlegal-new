"use client"

import { useQuery } from "@tanstack/react-query"

import type {
	SecretaryAssignedEnp,
	SecretaryOverview,
	SecretaryScopedFilterInput,
	SecretaryScopedListInput,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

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
