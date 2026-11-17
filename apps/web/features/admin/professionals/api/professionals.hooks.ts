import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"

import type {
	AdminListProfessionalsInput,
	AdminListProfessionalsResult,
	AdminProfessionalDocumentAccessInput,
	AdminProfessionalDocumentAccessResult,
	ProfessionalDossier,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const client = orpcClient as any

export function useProfessionalsQuery(input: AdminListProfessionalsInput) {
	return useQuery<AdminListProfessionalsResult>({
		...api.admin.listProfessionals.queryOptions({ input }),
		placeholderData: keepPreviousData,
		staleTime: 30 * 1000,
	})
}

/**
 * Every fetch of a dossier writes an audit row (plan §5), so the detail is not refetched on
 * focus or reconnect and isn't retried automatically; "Try again" refetches explicitly.
 */
export function useProfessionalQuery(userId: string) {
	return useQuery<ProfessionalDossier>({
		...api.admin.getProfessional.queryOptions({ input: { userId } }),
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: 0,
		retry: false,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	})
}

/** Audited, 60-second document link; the caller uses the URL immediately and never shows it. */
export function useProfessionalDocumentAccessMutation() {
	return useMutation<
		AdminProfessionalDocumentAccessResult,
		unknown,
		AdminProfessionalDocumentAccessInput
	>({
		mutationFn: input => client.admin.getProfessionalDocumentAccess(input),
	})
}
