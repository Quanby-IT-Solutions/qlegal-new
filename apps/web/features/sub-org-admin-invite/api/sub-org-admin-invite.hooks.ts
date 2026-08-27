import { useMutation, useQuery } from "@tanstack/react-query"

import type {
	SubOrgAdminInviteAccept,
	SubOrgAdminInviteAcceptResult,
	SubOrgAdminInviteResolve,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useSubOrgAdminInviteResolveQuery(token: string | null) {
	return useQuery<SubOrgAdminInviteResolve>({
		...api.subOrgAdminInvite.resolve.queryOptions({
			input: { token: token ?? "" },
			staleTime: 60 * 1000,
			enabled: Boolean(token?.trim()),
		}),
	})
}

export function useAcceptSubOrgAdminInviteMutation() {
	return useMutation({
		mutationFn: async (input: SubOrgAdminInviteAccept) =>
			(
				orpcClient as {
					subOrgAdminInvite: {
						accept: (input: SubOrgAdminInviteAccept) => Promise<SubOrgAdminInviteAcceptResult>
					}
				}
			).subOrgAdminInvite.accept(input),
	})
}
