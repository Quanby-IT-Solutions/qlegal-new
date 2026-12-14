import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	ClaimEnterpriseEnpInviteResult,
	CreateEnterpriseInput,
	CreateEnterpriseResult,
	Enterprise,
	EnterpriseBookingList,
	EnterpriseClient,
	EnterpriseClientJoinLink,
	EnterpriseEnpInvite,
	EnterpriseEnpInviteResolve,
	EnterpriseInFlight,
	EnterpriseLinkImpact,
	EnterpriseLinkInvite,
	EnterpriseLinkInviteResolve,
	EnterpriseMember,
	MoveEnterpriseInput,
	SetEnterpriseStatusInput,
	TransferEnterpriseMemberInput,
	TransferEnterpriseMemberResult,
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
		transferMember: (
			input: TransferEnterpriseMemberInput
		) => Promise<TransferEnterpriseMemberResult>
		removeMember: (input: { id: string; email: string }) => Promise<{ ok: true }>
		ensureEnpInvite: (input: { id: string }) => Promise<EnterpriseEnpInvite>
		claimEnpInvite: (input: { token: string }) => Promise<ClaimEnterpriseEnpInviteResult>
		inviteClient: (input: {
			id: string
			email: string
			name?: string
		}) => Promise<EnterpriseClientMutation>
		resendClientInvite: (input: { inviteId: string }) => Promise<EnterpriseClientMutation>
		revokeClientInvite: (input: { inviteId: string }) => Promise<EnterpriseClientMutation>
		removeClient: (input: { id: string; userId: string }) => Promise<EnterpriseClientMutation>
		clientJoinLink: (input: { id: string; rotate?: boolean }) => Promise<EnterpriseClientJoinLink>
		unlink: (input: { id: string }) => Promise<{ ok: true; inFlight: EnterpriseInFlight }>
		createLinkInvite: (input: { parentId: string; email: string }) => Promise<EnterpriseLinkInvite>
		resendLinkInvite: (input: { inviteId: string }) => Promise<EnterpriseLinkInvite>
		cancelLinkInvite: (input: { inviteId: string }) => Promise<EnterpriseLinkInvite>
		acceptLinkInvite: (input: { token: string }) => Promise<EnterpriseLinkDecision>
		declineLinkInvite: (input: { token: string }) => Promise<EnterpriseLinkDecision>
	}
}

type EnterpriseClientMutation = { ok: true; email?: string }
type EnterpriseLinkDecision = { ok: true; parentName: string; childName: string | null }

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
		mutationFn: (input: { id: string; email: string }) => client.enterprise.removeMember(input),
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
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.authProfile.key(),
			})
		},
	})
}

// --- T-014: enterprise clients ---------------------------------------------------------------

export function useEnterpriseClientsQuery(enterpriseId: string | null) {
	return useQuery<EnterpriseClient[]>({
		...api.enterprise.listClients.queryOptions({
			input: { id: enterpriseId ?? "" },
			enabled: Boolean(enterpriseId),
		}),
	})
}

function invalidateClients(queryClient: ReturnType<typeof useQueryClient>) {
	return queryClient.invalidateQueries({ queryKey: api.enterprise.listClients.key() })
}

export function useInviteEnterpriseClientMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: string; email: string; name?: string }) =>
			client.enterprise.inviteClient(input),
		onSuccess: () => invalidateClients(queryClient),
	})
}

export function useResendEnterpriseClientInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (inviteId: string) => client.enterprise.resendClientInvite({ inviteId }),
		onSuccess: () => invalidateClients(queryClient),
	})
}

export function useRevokeEnterpriseClientInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (inviteId: string) => client.enterprise.revokeClientInvite({ inviteId }),
		onSuccess: () => invalidateClients(queryClient),
	})
}

export function useRemoveEnterpriseClientMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: string; userId: string }) => client.enterprise.removeClient(input),
		onSuccess: () => invalidateClients(queryClient),
	})
}

export function useEnterpriseClientJoinLinkMutation() {
	return useMutation({
		mutationFn: (input: { id: string; rotate?: boolean }) =>
			client.enterprise.clientJoinLink(input),
	})
}

// --- T-014: linking --------------------------------------------------------------------------

export function useEnterpriseLinkImpactQuery(
	enterpriseId: string | null,
	parentId: string | null,
	enabled = true
) {
	return useQuery<EnterpriseLinkImpact>({
		...api.enterprise.linkImpact.queryOptions({
			input: { id: enterpriseId ?? "", ...(parentId ? { parentId } : {}) },
			enabled: Boolean(enterpriseId) && enabled,
		}),
	})
}

export function useUnlinkEnterpriseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: string) => client.enterprise.unlink({ id }),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useEnterpriseLinkInvitesQuery(parentId: string | null) {
	return useQuery<EnterpriseLinkInvite[]>({
		...api.enterprise.listLinkInvites.queryOptions({
			input: { id: parentId ?? "" },
			enabled: Boolean(parentId),
		}),
	})
}

function invalidateLinkInvites(queryClient: ReturnType<typeof useQueryClient>) {
	return queryClient.invalidateQueries({ queryKey: api.enterprise.listLinkInvites.key() })
}

export function useCreateEnterpriseLinkInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { parentId: string; email: string }) =>
			client.enterprise.createLinkInvite(input),
		onSuccess: () => invalidateLinkInvites(queryClient),
	})
}

export function useResendEnterpriseLinkInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (inviteId: string) => client.enterprise.resendLinkInvite({ inviteId }),
		onSuccess: () => invalidateLinkInvites(queryClient),
	})
}

export function useCancelEnterpriseLinkInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (inviteId: string) => client.enterprise.cancelLinkInvite({ inviteId }),
		onSuccess: () => invalidateLinkInvites(queryClient),
	})
}

export function useEnterpriseLinkInviteResolveQuery(token: string | null, enabled = true) {
	return useQuery<EnterpriseLinkInviteResolve>({
		...api.enterprise.resolveLinkInvite.queryOptions({
			input: { token: token ?? "" },
			enabled: Boolean(token?.trim()) && enabled,
			retry: false,
		}),
	})
}

export function useAcceptEnterpriseLinkInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (token: string) => client.enterprise.acceptLinkInvite({ token }),
		onSuccess: () => invalidateEnterprises(queryClient),
	})
}

export function useDeclineEnterpriseLinkInviteMutation() {
	return useMutation({
		mutationFn: (token: string) => client.enterprise.declineLinkInvite({ token }),
	})
}

// --- T-014: bookings -------------------------------------------------------------------------

export function useEnterpriseBookingsQuery(filter: "all" | "in_progress" | "completed") {
	return useQuery<EnterpriseBookingList>({
		...api.enterprise.listBookings.queryOptions({ input: { filter } }),
	})
}
