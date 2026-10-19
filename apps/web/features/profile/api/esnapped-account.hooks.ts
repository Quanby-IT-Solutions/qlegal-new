"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { ConnectEsnappedAccountInput, EsnappedAccountStatus } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type EsnappedAccountClient = {
	esnappedAccount: {
		connect: (input: ConnectEsnappedAccountInput) => Promise<EsnappedAccountStatus>
		reverify: () => Promise<EsnappedAccountStatus>
		disconnect: () => Promise<EsnappedAccountStatus>
	}
}

const client = () => (orpcClient as unknown as EsnappedAccountClient).esnappedAccount

export function useEsnappedAccountStatusQuery(options?: { enabled?: boolean }) {
	return useQuery<EsnappedAccountStatus>({
		...api.esnappedAccount.status.queryOptions(),
		staleTime: 30_000,
		enabled: options?.enabled ?? true,
	})
}

function useEsnappedAccountMutation<TInput>(fn: (input: TInput) => Promise<EsnappedAccountStatus>) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: fn,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.esnappedAccount.status.key() })
		},
	})
}

export function useConnectEsnappedAccountMutation() {
	return useEsnappedAccountMutation((input: ConnectEsnappedAccountInput) => client().connect(input))
}

export function useReverifyEsnappedAccountMutation() {
	return useEsnappedAccountMutation((_: void) => client().reverify())
}

export function useDisconnectEsnappedAccountMutation() {
	return useEsnappedAccountMutation((_: void) => client().disconnect())
}
