"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminPaymongoChildLinks,
	LinkPaymongoChildAccountInput,
	PaymongoChildAccountLinkStatus,
	PaymongoChildAccountsList,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

type PaymongoChildAccountClient = {
	status: () => Promise<PaymongoChildAccountLinkStatus>
	link: (input: LinkPaymongoChildAccountInput) => Promise<PaymongoChildAccountLinkStatus>
	reverify: () => Promise<PaymongoChildAccountLinkStatus>
	unlink: () => Promise<PaymongoChildAccountLinkStatus>
	adminChildren: (input?: { searchTerm?: string }) => Promise<PaymongoChildAccountsList>
	adminLinks: () => Promise<AdminPaymongoChildLinks>
	adminSetLink: (input: {
		enpUserId: string
		childAccountId: string
	}) => Promise<PaymongoChildAccountLinkStatus>
	adminClearLink: (input: { enpUserId: string }) => Promise<PaymongoChildAccountLinkStatus>
	adminReverify: (input: { enpUserId: string }) => Promise<PaymongoChildAccountLinkStatus>
}

const client = () =>
	(orpcClient as unknown as { paymongoChildAccount: PaymongoChildAccountClient }).paymongoChildAccount

export function usePaymongoChildAccountStatusQuery(options?: { enabled?: boolean }) {
	return useQuery<PaymongoChildAccountLinkStatus>({
		...api.paymongoChildAccount.status.queryOptions(),
		staleTime: 30_000,
		enabled: options?.enabled ?? true,
	})
}

function useInvalidateOwn() {
	const queryClient = useQueryClient()
	return async () => {
		await queryClient.invalidateQueries({ queryKey: api.paymongoChildAccount.status.key() })
	}
}

export function useLinkPaymongoChildAccountMutation() {
	const invalidate = useInvalidateOwn()
	return useMutation({
		mutationFn: (input: LinkPaymongoChildAccountInput) => client().link(input),
		onSuccess: invalidate,
	})
}

export function useReverifyPaymongoChildAccountMutation() {
	const invalidate = useInvalidateOwn()
	return useMutation({ mutationFn: () => client().reverify(), onSuccess: invalidate })
}

export function useUnlinkPaymongoChildAccountMutation() {
	const invalidate = useInvalidateOwn()
	return useMutation({ mutationFn: () => client().unlink(), onSuccess: invalidate })
}

export function useAdminPaymongoChildAccountsQuery(searchTerm?: string) {
	return useQuery<PaymongoChildAccountsList>({
		queryKey: ["admin-paymongo-children", searchTerm ?? ""],
		queryFn: () => client().adminChildren(searchTerm ? { searchTerm } : undefined),
		staleTime: 30_000,
	})
}

export function useAdminPaymongoChildLinksQuery() {
	return useQuery<AdminPaymongoChildLinks>({
		queryKey: ["admin-paymongo-links"],
		queryFn: () => client().adminLinks(),
		staleTime: 15_000,
	})
}

function useAdminMutation<TInput>(fn: (input: TInput) => Promise<PaymongoChildAccountLinkStatus>) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: fn,
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["admin-paymongo-links"] }),
				queryClient.invalidateQueries({ queryKey: ["admin-paymongo-children"] }),
			])
		},
	})
}

export function useAdminSetPaymongoChildLinkMutation() {
	return useAdminMutation((input: { enpUserId: string; childAccountId: string }) =>
		client().adminSetLink(input)
	)
}

export function useAdminClearPaymongoChildLinkMutation() {
	return useAdminMutation((input: { enpUserId: string }) => client().adminClearLink(input))
}

export function useAdminReverifyPaymongoChildLinkMutation() {
	return useAdminMutation((input: { enpUserId: string }) => client().adminReverify(input))
}
