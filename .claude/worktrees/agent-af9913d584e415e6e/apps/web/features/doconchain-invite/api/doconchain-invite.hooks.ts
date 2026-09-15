import { useMutation, useQuery } from "@tanstack/react-query"

import type {
	DoconchainInviteResolve,
	DoconchainInviteSubmit,
	DoconchainInviteSubmitResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useDoconchainInviteResolveQuery(token: string | null) {
	return useQuery<DoconchainInviteResolve>({
		...api.doconchainInvite.resolve.queryOptions({
			input: { token: token ?? "" },
			staleTime: 60 * 1000,
			enabled: Boolean(token?.trim()),
		}),
	})
}

export function useSubmitDoconchainInviteMutation() {
	return useMutation({
		mutationFn: async (input: DoconchainInviteSubmit) =>
			(
				orpcClient as {
					doconchainInvite: {
						submit: (input: DoconchainInviteSubmit) => Promise<DoconchainInviteSubmitResult>
					}
				}
			).doconchainInvite.submit(input),
	})
}
