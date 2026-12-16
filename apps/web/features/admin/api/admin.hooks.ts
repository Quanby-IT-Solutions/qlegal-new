import { useCallback } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AccountTier,
	AdminApproveChatbotDocumentUploadInput,
	AdminApproveChatbotOcrUploadInput,
	AdminAuditEvent,
	AdminChatbotDocumentExtractInput,
	AdminChatbotOcrExtractInput,
	AdminCreateChatbotKnowledgeItemInput,
	AdminCreateIntegrationApiKeyInput,
	AdminCreateIntegrationApiKeyResult,
	AdminCreateSecretaryInput,
	AdminCreateSecretaryResult,
	AdminDashboardStats,
	AdminDoconchainParentOrg,
	AdminDoconchainParentOrgSyncResult,
	AdminDoconchainSubOrg,
	AdminDoconchainSubOrgCreateResult,
	AdminDoconchainSubOrgCredentials,
	AdminDoconchainSubOrgInvite,
	AdminDoconchainSubOrgMember,
	AdminDoconchainSubOrgSecretReveal,
	AdminDoconchainSubOrgType,
	AdminDoconchainTransferCreditsResult,
	AdminEnpPartnerApplication,
	AdminFirmClientInvite,
	AdminGrantQreditsToEnpInput,
	AdminGrantQreditsToEnpResult,
	AdminIdentityAudit,
	AdminManualDeclineReason,
	AdminNotifyIdentityAuditResult,
	AdminIntegrationApiKey,
	AdminListChatbotConversationsInput,
	AdminListChatbotConversationsResult,
	AdminListChatbotKnowledgeInput,
	AdminListChatbotKnowledgeResult,
	AdminListCtcRequestsInput,
	AdminListCtcRequestsResult,
	AdminListCtcReviewRequestsInput,
	AdminListCtcReviewRequestsResult,
	AdminListEnpPartnerApplicationsInput,
	AdminListEnpPartnerApplicationsResult,
	AdminListPartnerOrdersInput,
	AdminListPartnerOrdersResult,
	AdminListSalesLeadsInput,
	AdminListSalesLeadsResult,
	AdminListSecretaryLogsInput,
	AdminListSecretaryLogsResult,
	AdminListUsersInput,
	AdminListUsersResult,
	AdminManualIdentitySummary,
	AdminPartnerOrder,
	AdminRecordExternalQuotePaymentProofInput,
	AdminRefundExecutionResult,
	AdminRegistryOversightEntry,
	AdminResendSubOrgAdminInviteResult,
	AdminRevealIntegrationApiKeyResult,
	AdminRotateIntegrationWebhookSecretResult,
	AdminSalesLead,
	AdminSaveManualIdentityInput,
	AdminScSyncStatus,
	AdminSecretary,
	AdminSetChatbotKnowledgeItemFeaturedInput,
	AdminSubOrgUpdate,
	AdminSyncIdentityAuditResult,
	AdminApproveIdentityAuditInput,
	AdminApproveIdentityAuditResult,
	AdminSyncQlearnEnpProfilesResult,
	AdminUpdateChatbotKnowledgeItemInput,
	AdminUpdateEnpPartnerApplicationStatusInput,
	AdminUpdateIntegrationApiKeyInput,
	AdminUpdatePartnerOrderStatusInput,
	AdminUpdateSalesLeadStatusInput,
	AdminUser,
	ChatbotConversationDetail,
	ChatbotDocumentUpload,
	ChatbotKnowledgeItem,
	ChatbotOcrUpload,
	CreateMaintenanceWindowInput,
	MaintenanceStatus,
	MaintenanceWindow,
	SetMaintenanceModeInput,
	SubOrg,
	UserRole,
} from "@repo/contracts"

import { invalidateAndBroadcastMaintenanceCache } from "@/core/lib/maintenance-cache-sync"
import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminUsersQuery(input: AdminListUsersInput) {
	return useQuery<AdminListUsersResult>({
		...api.admin.listUsers.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
	})
}

const ADMIN_USERS_EXPORT_PAGE_SIZE = 100

/** Every user matching the filters, paged at the API max `limit` (100). */
export async function fetchAllAdminUsers(
	queryClient: ReturnType<typeof useQueryClient>,
	filters: Omit<AdminListUsersInput, "page" | "limit">
): Promise<AdminUser[]> {
	const byId = new Map<string, AdminUser>()
	for (let page = 0; ; page++) {
		const result = (await queryClient.fetchQuery(
			api.admin.listUsers.queryOptions({
				input: { ...filters, page, limit: ADMIN_USERS_EXPORT_PAGE_SIZE },
			})
		)) as AdminListUsersResult
		for (const user of result.items) byId.set(user.id, user)
		if (result.items.length < ADMIN_USERS_EXPORT_PAGE_SIZE || byId.size >= result.total) break
	}
	return [...byId.values()]
}

export function useAdminDashboardQuery() {
	return useQuery<AdminDashboardStats>({
		...api.admin.dashboard.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminIdentityAuditsQuery() {
	return useQuery<AdminIdentityAudit[]>({
		...api.admin.identityAudits.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useSyncIdentityAuditMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: string; manualDeclineReason?: AdminManualDeclineReason }) =>
			(
				orpcClient as {
					admin: {
						syncIdentityAudit: (input: {
							id: string
							manualDeclineReason?: AdminManualDeclineReason
						}) => Promise<AdminSyncIdentityAuditResult>
					}
				}
			).admin.syncIdentityAudit(input),
		onSettled: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.identityAudits.key() })
		},
	})
}

export function useNotifyIdentityAuditMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: string }) =>
			(
				orpcClient as {
					admin: {
						notifyIdentityAudit: (input: { id: string }) => Promise<AdminNotifyIdentityAuditResult>
					}
				}
			).admin.notifyIdentityAudit(input),
		onSettled: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.identityAudits.key() })
		},
	})
}

export function useApproveIdentityAuditMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: AdminApproveIdentityAuditInput) =>
			(
				orpcClient as {
					admin: {
						approveIdentityAudit: (
							input: AdminApproveIdentityAuditInput
						) => Promise<AdminApproveIdentityAuditResult>
					}
				}
			).admin.approveIdentityAudit(input),
		onSettled: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.identityAudits.key() })
		},
	})
}

export function useAdminScSyncQuery() {
	return useQuery<AdminScSyncStatus[]>({
		...api.admin.scSyncStatus.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminSalesLeadsQuery(input: AdminListSalesLeadsInput) {
	return useQuery<AdminListSalesLeadsResult>({
		...api.admin.listSalesLeads.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useAdminSalesLeadQuery(id: number) {
	return useQuery<AdminSalesLead>({
		...api.admin.getSalesLead.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && id > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useUpdateAdminSalesLeadStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminUpdateSalesLeadStatusInput) =>
			(
				orpcClient as {
					admin: {
						updateSalesLeadStatus: (
							input: AdminUpdateSalesLeadStatusInput
						) => Promise<AdminSalesLead>
					}
				}
			).admin.updateSalesLeadStatus(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSalesLeads.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getSalesLead.key() })
		},
	})
}

export function useAdminPartnerOrdersQuery(input: AdminListPartnerOrdersInput) {
	return useQuery<AdminListPartnerOrdersResult>({
		...api.admin.listPartnerOrders.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useAdminPartnerOrderQuery(id: number) {
	return useQuery<AdminPartnerOrder>({
		...api.admin.getPartnerOrder.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && id > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useUpdateAdminPartnerOrderStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminUpdatePartnerOrderStatusInput) =>
			(
				orpcClient as {
					admin: {
						updatePartnerOrderStatus: (
							input: AdminUpdatePartnerOrderStatusInput
						) => Promise<AdminPartnerOrder>
					}
				}
			).admin.updatePartnerOrderStatus(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPartnerOrders.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getPartnerOrder.key() })
		},
	})
}

export function useAdminEnpPartnerApplicationsQuery(input: AdminListEnpPartnerApplicationsInput) {
	return useQuery<AdminListEnpPartnerApplicationsResult>({
		...api.admin.listEnpPartnerApplications.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useAdminEnpPartnerApplicationQuery(id: number) {
	return useQuery<AdminEnpPartnerApplication>({
		...api.admin.getEnpPartnerApplication.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && id > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useUpdateAdminEnpPartnerApplicationStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminUpdateEnpPartnerApplicationStatusInput) =>
			(
				orpcClient as {
					admin: {
						updateEnpPartnerApplicationStatus: (
							input: AdminUpdateEnpPartnerApplicationStatusInput
						) => Promise<AdminEnpPartnerApplication>
					}
				}
			).admin.updateEnpPartnerApplicationStatus(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listEnpPartnerApplications.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getEnpPartnerApplication.key() })
		},
	})
}

export function useRevokeCertificateMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: { revokeCertificate: (input: { userId: string }) => Promise<{ ok: true }> }
				}
			).admin.revokeCertificate({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useReinstateCertificateMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: { reinstateCertificate: (input: { userId: string }) => Promise<{ ok: true }> }
				}
			).admin.reinstateCertificate({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

type ScCommissionStatus =
	| "active"
	| "inactive"
	| "cancelled"
	| "revoked"
	| "disqualified"
	| "suspended"
	| "unknown"

export function useSetEnpScCommissionStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { userId: string; status: ScCommissionStatus }) =>
			(
				orpcClient as {
					admin: {
						setEnpScCommissionStatus: (input: {
							userId: string
							status: ScCommissionStatus
						}) => Promise<AdminUser>
					}
				}
			).admin.setEnpScCommissionStatus(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useSyncEnpScCommissionFromScMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: {
						syncEnpScCommissionFromSc: (input: { userId: string }) => Promise<AdminUser>
					}
				}
			).admin.syncEnpScCommissionFromSc({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

type UpdateUserRoleInput = {
	userId: string
	role: UserRole
	/** The target's `AdminUser.role` as shown; a stale value is a 409 CONFLICT (T-009). */
	expectedCurrentRole: AdminUser["role"]
}

/** Refetch the Users & Roles list (role-change dialog "Refresh"). */
export function useRefreshAdminUsers() {
	const queryClient = useQueryClient()
	return useCallback(
		() => queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() }),
		[queryClient]
	)
}

export function useUpdateUserRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateUserRoleInput) =>
			(
				orpcClient as {
					admin: {
						updateUserRole: (input: UpdateUserRoleInput) => Promise<unknown>
					}
				}
			).admin.updateUserRole(input),
		// A conflict or refusal is final; refresh the list either way so the row shows the truth.
		retry: false,
		onSettled: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useSetComplianceAccessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { userId: string; granted: boolean }) =>
			(
				orpcClient as {
					admin: {
						setComplianceAccess: (input: { userId: string; granted: boolean }) => Promise<AdminUser>
					}
				}
			).admin.setComplianceAccess(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useSetUserKycBypassMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { userId: string; enabled: boolean }) =>
			(
				orpcClient as {
					admin: {
						setUserKycBypass: (input: { userId: string; enabled: boolean }) => Promise<AdminUser>
					}
				}
			).admin.setUserKycBypass(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

/** Manual government ID on a user (super admin). Signed image links last 5 minutes. */
export function useAdminUserManualIdentityQuery(userId: string, enabled: boolean) {
	return useQuery<AdminManualIdentitySummary>({
		...api.admin.getUserManualIdentity.queryOptions({ input: { userId } }),
		enabled: enabled && Boolean(userId),
		staleTime: 60_000,
	})
}

export function useSaveUserManualIdentityMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminSaveManualIdentityInput) =>
			(
				orpcClient as {
					admin: {
						saveUserManualIdentity: (
							input: AdminSaveManualIdentityInput
						) => Promise<AdminManualIdentitySummary>
					}
				}
			).admin.saveUserManualIdentity(input),
		onSuccess: async (_data, input) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() }),
				queryClient.invalidateQueries({
					queryKey: api.admin.getUserManualIdentity.key({ input: { userId: input.userId } }),
				}),
			])
		},
	})
}

export function useSetUserAccountTierMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { userId: string; accountTier: AccountTier }) =>
			(
				orpcClient as {
					admin: {
						setUserAccountTier: (input: {
							userId: string
							accountTier: AccountTier
						}) => Promise<AdminUser>
					}
				}
			).admin.setUserAccountTier(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() }),
				queryClient.invalidateQueries({ queryKey: api.appointment.searchDirectory.key() }),
			])
		},
	})
}

export function useGrantQreditsToEnpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminGrantQreditsToEnpInput) =>
			(
				orpcClient as {
					admin: {
						grantQreditsToEnp: (
							input: AdminGrantQreditsToEnpInput
						) => Promise<AdminGrantQreditsToEnpResult>
					}
				}
			).admin.grantQreditsToEnp(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function usePromoteUserToEnpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: {
						promoteUserToEnp: (input: { userId: string }) => Promise<{ created: boolean }>
					}
				}
			).admin.promoteUserToEnp({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useSetUserEmailMfaMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { userId: string; enabled: boolean }) =>
			(
				orpcClient as {
					admin: {
						setUserEmailMfa: (input: { userId: string; enabled: boolean }) => Promise<AdminUser>
					}
				}
			).admin.setUserEmailMfa(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useSoftDeleteUserMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: { softDeleteUser: (input: { userId: string }) => Promise<{ ok: true }> }
				}
			).admin.softDeleteUser({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useSyncQlearnEnpProfilesMutation() {
	return useMutation({
		mutationFn: async () =>
			(
				orpcClient as {
					admin: {
						syncQlearnEnpProfiles: () => Promise<AdminSyncQlearnEnpProfilesResult>
					}
				}
			).admin.syncQlearnEnpProfiles(),
	})
}

export function useRestoreUserMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: { restoreUser: (input: { userId: string }) => Promise<{ ok: true }> }
				}
			).admin.restoreUser({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listUsers.key() })
		},
	})
}

export function useAdminSubOrgsQuery() {
	return useQuery<SubOrg[]>({
		...api.admin.listSubOrgs.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminSecretaryLogsQuery(input: AdminListSecretaryLogsInput) {
	return useQuery<AdminListSecretaryLogsResult>({
		...api.admin.listSecretaryLogs.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
		placeholderData: previous => previous,
	})
}

export function useAdminSecretariesQuery() {
	return useQuery<AdminSecretary[]>({
		...api.admin.listSecretaries.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useCreateAdminSecretaryMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminCreateSecretaryInput) =>
			(
				orpcClient as {
					admin: {
						createSecretary: (
							input: AdminCreateSecretaryInput
						) => Promise<AdminCreateSecretaryResult>
					}
				}
			).admin.createSecretary(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
		},
	})
}

export function useDeactivateAdminSecretaryMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (userId: string) =>
			(
				orpcClient as {
					admin: { deactivateSecretary: (input: { userId: string }) => Promise<{ ok: true }> }
				}
			).admin.deactivateSecretary({ userId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
		},
	})
}

export function useAdminDoconchainParentOrgQuery(enabled = true) {
	return useQuery<AdminDoconchainParentOrg>({
		...api.admin.doconchainParentOrg.queryOptions({
			staleTime: 5 * 60 * 1000,
		}),
		enabled,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		refetchOnMount: false,
	})
}

type AdminDoconchainParentOrgSyncInput = {
	emails?: string[]
	syncAllNonDeleted?: boolean
	limit?: number
}

export function useSyncAdminDoconchainParentOrgMembersMutation() {
	return useMutation({
		mutationFn: async (input: AdminDoconchainParentOrgSyncInput) =>
			(
				orpcClient as {
					admin: {
						syncDoconchainParentOrgMembers: (
							input: AdminDoconchainParentOrgSyncInput
						) => Promise<AdminDoconchainParentOrgSyncResult>
					}
				}
			).admin.syncDoconchainParentOrgMembers(input),
	})
}

export function useAdminDoconchainSubOrgsQuery(enabled = true) {
	return useQuery<AdminDoconchainSubOrg[]>({
		...api.admin.listDoconchainSubOrgs.queryOptions({
			staleTime: 5 * 60 * 1000,
		}),
		enabled,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		refetchOnMount: false,
	})
}

export function useAdminDoconchainSubOrgTypesQuery(enabled = true) {
	return useQuery<AdminDoconchainSubOrgType[]>({
		...api.admin.listDoconchainSubOrgTypes.queryOptions({
			staleTime: 30 * 60 * 1000,
		}),
		enabled,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		refetchOnMount: false,
	})
}

type AdminDoconchainSubOrgCreateInput = {
	name: string
	address: string
	subOrganizationTypeName: string
	adminName: string
	adminEmail: string
	photo?: { filename: string; contentType: string; base64: string }
}

export function useCreateAdminDoconchainSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminDoconchainSubOrgCreateInput) =>
			(
				orpcClient as {
					admin: {
						createDoconchainSubOrg: (
							input: AdminDoconchainSubOrgCreateInput
						) => Promise<AdminDoconchainSubOrgCreateResult>
					}
				}
			).admin.createDoconchainSubOrg(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.admin.listDoconchainSubOrgs.key() }),
				queryClient.invalidateQueries({ queryKey: api.admin.doconchainParentOrg.key() }),
				queryClient.invalidateQueries({
					queryKey: api.admin.getDoconchainSubOrgCredentials.key(),
				}),
			])
		},
	})
}

export function useAdminDoconchainSubOrgCredentialsQuery(subOrganizationUuid: string | null) {
	return useQuery<AdminDoconchainSubOrgCredentials>({
		...api.admin.getDoconchainSubOrgCredentials.queryOptions({
			input: { subOrganizationUuid: subOrganizationUuid ?? "" },
			staleTime: 30 * 1000,
			enabled: Boolean(subOrganizationUuid?.trim()),
		}),
	})
}

export function useRevealAdminDoconchainSubOrgSecretMutation() {
	return useMutation({
		mutationFn: async (input: { id: string }) =>
			(
				orpcClient as {
					admin: {
						revealDoconchainSubOrgSecret: (input: {
							id: string
						}) => Promise<AdminDoconchainSubOrgSecretReveal>
					}
				}
			).admin.revealDoconchainSubOrgSecret(input),
	})
}

type AdminDoconchainTransferCreditsInput = {
	subOrganizationUuid: string
	credits: number
}

export function useTransferAdminDoconchainCreditsToSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminDoconchainTransferCreditsInput) =>
			(
				orpcClient as {
					admin: {
						transferDoconchainCreditsToSubOrg: (
							input: AdminDoconchainTransferCreditsInput
						) => Promise<AdminDoconchainTransferCreditsResult>
					}
				}
			).admin.transferDoconchainCreditsToSubOrg(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.admin.listDoconchainSubOrgs.key() }),
				queryClient.invalidateQueries({ queryKey: api.admin.doconchainParentOrg.key() }),
			])
		},
	})
}

type AdminDoconchainSubOrgInviteEnsureInput = {
	subOrganizationUuid: string
	doconchainOrganizationId: string
	name: string
}

export function useEnsureAdminDoconchainSubOrgInviteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminDoconchainSubOrgInviteEnsureInput) =>
			(
				orpcClient as {
					admin: {
						ensureDoconchainSubOrgInvite: (
							input: AdminDoconchainSubOrgInviteEnsureInput
						) => Promise<AdminDoconchainSubOrgInvite>
					}
				}
			).admin.ensureDoconchainSubOrgInvite(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.admin.listDoconchainSubOrgs.key() }),
				queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() }),
			])
		},
	})
}

export function useResendAdminSubOrgAdminInviteMutation() {
	return useMutation({
		mutationFn: async (input: { subOrganizationUuid: string }) =>
			(
				orpcClient as {
					admin: {
						resendSubOrgAdminInvite: (input: {
							subOrganizationUuid: string
						}) => Promise<AdminResendSubOrgAdminInviteResult>
					}
				}
			).admin.resendSubOrgAdminInvite(input),
	})
}

type AdminDoconchainMoveMemberInput = {
	email: string
	organizationId: string
	role?: string
}

export function useMoveAdminDoconchainOrgMemberMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminDoconchainMoveMemberInput) =>
			(
				orpcClient as {
					admin: {
						moveDoconchainOrgMember: (input: AdminDoconchainMoveMemberInput) => Promise<unknown>
					}
				}
			).admin.moveDoconchainOrgMember({
				...input,
				role: input.role ?? "Member",
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listDoconchainSubOrgMembers.key(),
			})
		},
	})
}

export function useAdminDoconchainSubOrgMembersQuery(subOrganizationUuid: string | null) {
	return useQuery<AdminDoconchainSubOrgMember[]>({
		...api.admin.listDoconchainSubOrgMembers.queryOptions({
			input: { subOrganizationUuid: subOrganizationUuid ?? "" },
			staleTime: 30 * 1000,
			enabled: Boolean(subOrganizationUuid?.trim()),
		}),
	})
}

type AdminDoconchainDeleteSubOrgMemberInput = {
	subOrganizationUuid: string
	subOrgMemberId: string
}

export function useDeleteAdminDoconchainSubOrgMemberMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminDoconchainDeleteSubOrgMemberInput) =>
			(
				orpcClient as {
					admin: {
						deleteDoconchainSubOrgMember: (
							input: AdminDoconchainDeleteSubOrgMemberInput
						) => Promise<{ ok: true }>
					}
				}
			).admin.deleteDoconchainSubOrgMember(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listDoconchainSubOrgMembers.key(),
			})
		},
	})
}

type AdminDoconchainDeleteSubOrgInput = {
	subOrganizationUuid: string
}

export function useDeleteAdminDoconchainSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminDoconchainDeleteSubOrgInput) =>
			(
				orpcClient as {
					admin: {
						deleteDoconchainSubOrg: (
							input: AdminDoconchainDeleteSubOrgInput
						) => Promise<{ ok: true; message: string | null }>
					}
				}
			).admin.deleteDoconchainSubOrg(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.admin.listDoconchainSubOrgs.key() }),
				queryClient.invalidateQueries({ queryKey: api.admin.doconchainParentOrg.key() }),
				queryClient.invalidateQueries({
					queryKey: api.admin.getDoconchainSubOrgCredentials.key(),
				}),
			])
		},
	})
}

type AdminSubOrgCreateInput = {
	ownerUserId: string
	name: string
	kind: "personal" | "firm"
}

type AdminSubOrgUpdateInput = AdminSubOrgUpdate

export function useCreateAdminSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminSubOrgCreateInput) =>
			(
				orpcClient as {
					admin: { createSubOrg: (input: AdminSubOrgCreateInput) => Promise<SubOrg> }
				}
			).admin.createSubOrg(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
		},
	})
}

export function useUpdateAdminSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminSubOrgUpdateInput) =>
			(
				orpcClient as {
					admin: { updateSubOrg: (input: AdminSubOrgUpdateInput) => Promise<SubOrg> }
				}
			).admin.updateSubOrg(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
			await queryClient.invalidateQueries({ queryKey: api.authProfile.me.key() })
		},
	})
}

export function useSoftDeleteAdminSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(
				orpcClient as {
					admin: { softDeleteSubOrg: (input: { id: string }) => Promise<{ ok: true }> }
				}
			).admin.softDeleteSubOrg({ id }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
		},
	})
}

export function useAdminRegistryOversightQuery() {
	return useQuery<AdminRegistryOversightEntry[]>({
		...api.admin.registryOversight.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminCtcRequestsQuery(input: AdminListCtcRequestsInput) {
	return useQuery<AdminListCtcRequestsResult>({
		...api.admin.listCtcRequests.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
	})
}

/** RON-124: read-only oversight of current Certified True Copy requests. */
export function useAdminCtcReviewRequestsQuery(input: AdminListCtcReviewRequestsInput) {
	return useQuery<AdminListCtcReviewRequestsResult>({
		...api.admin.listCtcReviewRequests.queryOptions({
			input,
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminMaintenanceWindowsQuery(includePast = false) {
	return useQuery<MaintenanceWindow[]>({
		...api.maintenance.listForAdmin.queryOptions({
			input: { includePast },
			staleTime: 30 * 1000,
		}),
	})
}

export function useMaintenanceStatusQuery() {
	return useQuery<MaintenanceStatus>({
		...api.maintenance.getStatus.queryOptions({
			staleTime: 15 * 1000,
		}),
	})
}

export function useSetMaintenanceModeMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetMaintenanceModeInput) =>
			(
				orpcClient as {
					maintenance: { setMode: (input: SetMaintenanceModeInput) => Promise<MaintenanceStatus> }
				}
			).maintenance.setMode(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.maintenance.getStatus.key() })
		},
	})
}

async function invalidateMaintenanceQueries(queryClient: ReturnType<typeof useQueryClient>) {
	await invalidateAndBroadcastMaintenanceCache(queryClient)
}

export function useCreateMaintenanceWindowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateMaintenanceWindowInput) =>
			(
				orpcClient as {
					maintenance: {
						createForAdmin: (input: CreateMaintenanceWindowInput) => Promise<MaintenanceWindow>
					}
				}
			).maintenance.createForAdmin(input),
		onSuccess: async () => {
			await invalidateMaintenanceQueries(queryClient)
		},
	})
}

export function useCancelMaintenanceWindowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(
				orpcClient as {
					maintenance: { cancelForAdmin: (input: { id: string }) => Promise<{ ok: true }> }
				}
			).maintenance.cancelForAdmin({ id }),
		onSuccess: async () => {
			await invalidateMaintenanceQueries(queryClient)
		},
	})
}

export function useCompleteMaintenanceWindowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(
				orpcClient as {
					maintenance: { completeForAdmin: (input: { id: string }) => Promise<{ ok: true }> }
				}
			).maintenance.completeForAdmin({ id }),
		onSuccess: async () => {
			await invalidateMaintenanceQueries(queryClient)
		},
	})
}

export function useAdminPaymentsQuery() {
	return useQuery({
		...api.admin.listPayments.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminRefundRequestsQuery(
	status: "pending_approval" | "all" = "pending_approval"
) {
	return useQuery({
		...api.admin.listRefundRequests.queryOptions({
			input: { status },
			staleTime: 15 * 1000,
		}),
	})
}

export function useApproveRefundRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (requestId: string) =>
			(
				orpcClient as {
					admin: {
						approveRefundRequest: (input: {
							requestId: string
						}) => Promise<AdminRefundExecutionResult>
					}
				}
			).admin.approveRefundRequest({ requestId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listRefundRequests.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listPayments.key() })
		},
	})
}

export function useRejectRefundRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { requestId: string; reason: string }) =>
			(
				orpcClient as {
					admin: {
						rejectRefundRequest: (input: { requestId: string; reason: string }) => Promise<unknown>
					}
				}
			).admin.rejectRefundRequest(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listRefundRequests.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listPayments.key() })
		},
	})
}

export function useRefundPaymentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { paymentIntentId: string; reason: string }) =>
			(
				orpcClient as {
					admin: {
						refundPayment: (input: {
							paymentIntentId: string
							reason: string
						}) => Promise<AdminRefundExecutionResult>
					}
				}
			).admin.refundPayment(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPayments.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listRefundRequests.key() })
		},
	})
}

export function useMarkPaymentPaidMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (paymentIntentId: string) =>
			(
				orpcClient as {
					admin: { markPaymentPaid: (input: { paymentIntentId: string }) => Promise<unknown> }
				}
			).admin.markPaymentPaid({ paymentIntentId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPayments.key() })
		},
	})
}

export function useRecordExternalQuotePaymentProofMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminRecordExternalQuotePaymentProofInput) =>
			(
				orpcClient as {
					admin: {
						recordExternalQuotePaymentProof: (
							input: AdminRecordExternalQuotePaymentProofInput
						) => Promise<unknown>
					}
				}
			).admin.recordExternalQuotePaymentProof(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPayments.key() })
		},
	})
}

export function useAdminChatbotKnowledgeQuery(input: AdminListChatbotKnowledgeInput) {
	return useQuery<AdminListChatbotKnowledgeResult>({
		...api.admin.listChatbotKnowledge.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useCreateChatbotKnowledgeItemMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminCreateChatbotKnowledgeItemInput) =>
			(
				orpcClient as {
					admin: {
						createChatbotKnowledgeItem: (
							input: AdminCreateChatbotKnowledgeItemInput
						) => Promise<ChatbotKnowledgeItem>
					}
				}
			).admin.createChatbotKnowledgeItem(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useUpdateChatbotKnowledgeItemMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminUpdateChatbotKnowledgeItemInput) =>
			(
				orpcClient as {
					admin: {
						updateChatbotKnowledgeItem: (
							input: AdminUpdateChatbotKnowledgeItemInput
						) => Promise<ChatbotKnowledgeItem>
					}
				}
			).admin.updateChatbotKnowledgeItem(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useDeleteChatbotKnowledgeItemMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: number }) =>
			(
				orpcClient as {
					admin: { deleteChatbotKnowledgeItem: (input: { id: number }) => Promise<{ ok: true }> }
				}
			).admin.deleteChatbotKnowledgeItem(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useSetChatbotKnowledgeItemFeaturedMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminSetChatbotKnowledgeItemFeaturedInput) =>
			(
				orpcClient as {
					admin: {
						setChatbotKnowledgeItemFeatured: (
							input: AdminSetChatbotKnowledgeItemFeaturedInput
						) => Promise<ChatbotKnowledgeItem>
					}
				}
			).admin.setChatbotKnowledgeItemFeatured(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useAdminChatbotConversationsQuery(input: AdminListChatbotConversationsInput) {
	return useQuery<AdminListChatbotConversationsResult>({
		...api.admin.listChatbotConversations.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useAdminChatbotConversationQuery(id: number) {
	return useQuery<ChatbotConversationDetail>({
		...api.admin.getChatbotConversation.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && id > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useChatbotOcrPendingQuery() {
	return useQuery<ChatbotOcrUpload[]>({
		...api.admin.listPendingChatbotOcrUploads.queryOptions({ staleTime: 15 * 1000 }),
	})
}

export function useExtractChatbotOcrTextMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminChatbotOcrExtractInput) =>
			(
				orpcClient as {
					admin: {
						extractChatbotOcrText: (input: AdminChatbotOcrExtractInput) => Promise<ChatbotOcrUpload>
					}
				}
			).admin.extractChatbotOcrText(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listPendingChatbotOcrUploads.key(),
			})
		},
	})
}

export function useApproveChatbotOcrUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminApproveChatbotOcrUploadInput) =>
			(
				orpcClient as {
					admin: {
						approveChatbotOcrUpload: (input: AdminApproveChatbotOcrUploadInput) => Promise<unknown>
					}
				}
			).admin.approveChatbotOcrUpload(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listPendingChatbotOcrUploads.key(),
			})
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useDiscardChatbotOcrUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: number }) =>
			(
				orpcClient as {
					admin: { discardChatbotOcrUpload: (input: { id: number }) => Promise<{ ok: true }> }
				}
			).admin.discardChatbotOcrUpload(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listPendingChatbotOcrUploads.key(),
			})
		},
	})
}

export function useChatbotDocumentPendingQuery() {
	return useQuery<ChatbotDocumentUpload[]>({
		...api.admin.listPendingChatbotDocumentUploads.queryOptions({ staleTime: 15 * 1000 }),
	})
}

export function useExtractChatbotDocumentTextMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminChatbotDocumentExtractInput) =>
			(
				orpcClient as {
					admin: {
						extractChatbotDocumentText: (
							input: AdminChatbotDocumentExtractInput
						) => Promise<ChatbotDocumentUpload>
					}
				}
			).admin.extractChatbotDocumentText(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listPendingChatbotDocumentUploads.key(),
			})
		},
	})
}

export function useApproveChatbotDocumentUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminApproveChatbotDocumentUploadInput) =>
			(
				orpcClient as {
					admin: {
						approveChatbotDocumentUpload: (
							input: AdminApproveChatbotDocumentUploadInput
						) => Promise<unknown>
					}
				}
			).admin.approveChatbotDocumentUpload(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listPendingChatbotDocumentUploads.key(),
			})
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useDiscardChatbotDocumentUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: number }) =>
			(
				orpcClient as {
					admin: { discardChatbotDocumentUpload: (input: { id: number }) => Promise<{ ok: true }> }
				}
			).admin.discardChatbotDocumentUpload(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listPendingChatbotDocumentUploads.key(),
			})
		},
	})
}

export function useAdminFirmClientInvitesQuery(subOrgId: string | null) {
	return useQuery<AdminFirmClientInvite[]>({
		...api.admin.listFirmClientInvites.queryOptions({
			input: { subOrgId: subOrgId ?? "" },
			staleTime: 15 * 1000,
			enabled: Boolean(subOrgId?.trim()),
		}),
	})
}

export function useAdminIntegrationApiKeysQuery() {
	return useQuery<{ items: AdminIntegrationApiKey[] }>({
		...api.admin.listIntegrationApiKeys.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useCreateIntegrationApiKeyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminCreateIntegrationApiKeyInput) =>
			(
				orpcClient as {
					admin: {
						createIntegrationApiKey: (
							input: AdminCreateIntegrationApiKeyInput
						) => Promise<AdminCreateIntegrationApiKeyResult>
					}
				}
			).admin.createIntegrationApiKey(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listIntegrationApiKeys.key() })
		},
	})
}

export function useRevokeIntegrationApiKeyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(
				orpcClient as {
					admin: {
						revokeIntegrationApiKey: (input: { id: string }) => Promise<AdminIntegrationApiKey>
					}
				}
			).admin.revokeIntegrationApiKey({ id }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listIntegrationApiKeys.key() })
		},
	})
}

export function useRevealIntegrationApiKeyMutation() {
	return useMutation({
		mutationFn: async (id: string) =>
			(
				orpcClient as {
					admin: {
						revealIntegrationApiKey: (input: {
							id: string
						}) => Promise<AdminRevealIntegrationApiKeyResult>
					}
				}
			).admin.revealIntegrationApiKey({ id }),
	})
}

export function useUpdateIntegrationApiKeyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminUpdateIntegrationApiKeyInput) =>
			(
				orpcClient as {
					admin: {
						updateIntegrationApiKey: (
							input: AdminUpdateIntegrationApiKeyInput
						) => Promise<AdminIntegrationApiKey>
					}
				}
			).admin.updateIntegrationApiKey(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listIntegrationApiKeys.key() })
		},
	})
}

export function useRotateIntegrationWebhookSecretMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(
				orpcClient as {
					admin: {
						rotateIntegrationWebhookSecret: (input: {
							id: string
						}) => Promise<AdminRotateIntegrationWebhookSecretResult>
					}
				}
			).admin.rotateIntegrationWebhookSecret({ id }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listIntegrationApiKeys.key() })
		},
	})
}
