import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	ClaimEnterpriseEnpInviteResult,
	CreateEnterpriseInput,
	CreateEnterpriseResult,
	Enterprise,
	EnterpriseEnpInvite,
	EnterpriseEnpInviteResolve,
	EnterpriseMember,
	MoveEnterpriseInput,
	SetEnterpriseStatusInput,
	TransferEnterpriseMemberInput,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// oRPC OpenAPI client inference lags new contract routes until the client is rebuilt.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = orpc as any

const client = orpcClient as {
	enterprise: {
		create: (input: CreateEnterpriseInput) => Promise<CreateEnterpriseResult>
		move: (input: MoveEnterpriseInput) => Promise<{ ok: true }>
		setStatus: (input: SetEnterpriseStatusInput) => Promise<{ ok: true; removed?: boolean }>
		resendAdminInvite: (input: { id: string }) => Promise<{ ok: true; inviteEmail: string }>
		transferMember: (input: TransferEnterpriseMemberInput) => Promise<{ ok: true }>
		removeMember: (input: TransferEnterpriseMemberInput) => Promise<{ ok: true }>
		ensureEnpInvite: (input: { id: string }) => Promise<EnterpriseEnpInvite>
		claimEnpInvite: (input: { token: string }) => Promise<ClaimEnterpriseEnpInviteResult>
	}
}

function invalidateEnterprises(queryClient: ReturnType<typeof useQueryClient>) {
	return queryClient.invalidateQueries({ queryKey: api.enterprise.list.key() })
}

export function useEnterprisesQuery() {
	return useQuery<Enterprise[]>({
		...api.enterprise.list.queryOptions({ staleTime: 15 * 1000 }),
	})
}

export function useEnterpriseMembersQuery(enterpriseId: string | null) {
	return useQuery<EnterpriseMember[]>({
		...api.enterprise.listMembers.queryOptions({
			input: { id: enterpriseId ?? "" },
			enabled: Boolean(enterpriseId),
		}),
	})
}

export function useCreateEnterpriseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: CreateEnterpriseInput) => client.enterprise.create(input),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useMoveEnterpriseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: MoveEnterpriseInput) => client.enterprise.move(input),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useSetEnterpriseStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: SetEnterpriseStatusInput) => client.enterprise.setStatus(input),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useResendEnterpriseAdminInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: string) => client.enterprise.resendAdminInvite({ id }),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useTransferEnterpriseMemberMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: TransferEnterpriseMemberInput) => client.enterprise.transferMember(input),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useRemoveEnterpriseMemberMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: TransferEnterpriseMemberInput) => client.enterprise.removeMember(input),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useEnsureEnterpriseEnpInviteMutation() {
	return useMutation({
		mutationFn: (id: string) => client.enterprise.ensureEnpInvite({ id }),
	})
}

export function useEnterpriseEnpInviteResolveQuery(token: string | null) {
	return useQuery<EnterpriseEnpInviteResolve>({
		...api.enterprise.resolveEnpInvite.queryOptions({
			input: { token: token ?? "" },
			enabled: Boolean(token?.trim()),
		}),
	})
}

export function useClaimEnterpriseEnpInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (token: string) => client.enterprise.claimEnpInvite({ token }),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: api.authProfile.key(),
			}),
	})
}
