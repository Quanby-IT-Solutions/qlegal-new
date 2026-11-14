"use client"

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query"

import type { FieldPlacementStatus, SigningScope } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const SKIP_SCOPE: SigningScope = {
	kind: "meeting",
	appointmentId: "__skip__",
	documentFileObjectId: "__skip__",
}

export function fieldPlacementStatusKey(scope: SigningScope) {
	return api.qsignSigning.getFieldPlacementStatus.key({ input: scope })
}

/** Who may place fields on this qsign document now, and whether the ENP must confirm them. */
export function useFieldPlacementStatusQuery(
	scope: SigningScope | null,
	options?: { enabled?: boolean }
) {
	return useQuery({
		...api.qsignSigning.getFieldPlacementStatus.queryOptions({ input: scope ?? SKIP_SCOPE }),
		enabled: Boolean(scope) && (options?.enabled ?? true),
		staleTime: 5 * 1000,
		refetchOnWindowFocus: true,
	}) as UseQueryResult<FieldPlacementStatus>
}

/** ENP "Confirm fields": opens signing after the secretary placed or changed fields. */
export function useConfirmSigningFieldsMutation(scope: SigningScope) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).qsignSigning.confirmSigningFields(scope) as Promise<FieldPlacementStatus>,
		onSuccess: status => {
			queryClient.setQueryData(fieldPlacementStatusKey(scope), status)
		},
	})
}
