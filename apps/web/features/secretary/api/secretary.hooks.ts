"use client"

import { useQuery } from "@tanstack/react-query"

import type {
	SecretaryAppointmentRow,
	SecretaryDocumentReviewRow,
	SecretaryEnbAccessRow,
	SecretaryListInput,
	SecretaryOverview,
	SecretaryQuicksignRow,
	SecretaryRegistryActRow,
	SecretaryReport,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useSecretaryOverviewQuery(enpUserId?: string) {
	return useQuery<SecretaryOverview>({
		...api.secretary.overview.queryOptions({ input: enpUserId ? { enpUserId } : {} }),
		staleTime: 30 * 1000,
	})
}

export function useSecretaryAppointmentsQuery(input: Partial<SecretaryListInput> = {}) {
	return useQuery<SecretaryAppointmentRow[]>({
		...api.secretary.appointments.queryOptions({ input }),
		staleTime: 30 * 1000,
	})
}

export function useSecretaryDocumentReviewsQuery(input: Partial<SecretaryListInput> = {}) {
	return useQuery<SecretaryDocumentReviewRow[]>({
		...api.secretary.documentReviews.queryOptions({ input }),
		staleTime: 30 * 1000,
	})
}

export function useSecretaryQuicksignQuery(input: Partial<SecretaryListInput> = {}) {
	return useQuery<SecretaryQuicksignRow[]>({
		...api.secretary.quicksign.queryOptions({ input }),
		staleTime: 30 * 1000,
	})
}

export function useSecretaryEnbAccessQuery(input: Partial<SecretaryListInput> = {}) {
	return useQuery<SecretaryEnbAccessRow[]>({
		...api.secretary.enbAccess.queryOptions({ input }),
		staleTime: 30 * 1000,
	})
}

export function useSecretaryRegistryQuery(input: Partial<SecretaryListInput> = {}) {
	return useQuery<SecretaryRegistryActRow[]>({
		...api.secretary.registry.queryOptions({ input }),
		staleTime: 30 * 1000,
	})
}

export function useSecretaryReportsQuery(input: Partial<SecretaryListInput> = {}) {
	return useQuery<SecretaryReport>({
		...api.secretary.reports.queryOptions({ input }),
		staleTime: 30 * 1000,
	})
}
