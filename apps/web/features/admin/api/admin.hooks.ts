import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminAssignableEnp,
	AdminCreateSecretaryInput,
	AdminCreateSecretaryResult,
	AdminFirmDashboard,
	AdminFirmEnp,
	AdminListDoconchainSubOrgMembersResult,
	AdminRefundExecutionResult,
	AdminRegistryOversightEntry,
	AdminSecretary,
	AdminUser,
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

type SecretaryAdminClient = {
	admin: {
		createSecretary: (input: AdminCreateSecretaryInput) => Promise<AdminCreateSecretaryResult>
		deactivateSecretary: (input: { secretaryUserId: string }) => Promise<AdminSecretary>
		assignSecretaryEnp: (input: {
			secretaryUserId: string
			enpUserId: string
		}) => Promise<AdminSecretary>
		unassignSecretaryEnp: (input: {
			secretaryUserId: string
			enpUserId: string
		}) => Promise<AdminSecretary>
	}
}

const secretaryAdminClient = orpcClient as unknown as SecretaryAdminClient

export function useAdminUsersQuery() {
	return useQuery<AdminUser[]>({
		...api.admin.listUsers.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminSecretariesQuery() {
	return useQuery<AdminSecretary[]>({
		...api.admin.listSecretaries.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminFirmDashboardQuery() {
	return useQuery<AdminFirmDashboard>({
		...api.admin.getFirmDashboard.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminFirmEnpsQuery() {
	return useQuery<AdminFirmEnp[]>({
		...api.admin.listFirmEnps.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useAdminSecretaryAssignableEnpsQuery() {
	return useQuery<AdminAssignableEnp[]>({
		...api.admin.listSecretaryAssignableEnps.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useCreateSecretaryMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminCreateSecretaryInput) =>
			secretaryAdminClient.admin.createSecretary(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
		},
	})
}

export function useDeactivateSecretaryMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (secretaryUserId: string) =>
			secretaryAdminClient.admin.deactivateSecretary({ secretaryUserId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
		},
	})
}

export function useAssignSecretaryEnpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { secretaryUserId: string; enpUserId: string }) =>
			secretaryAdminClient.admin.assignSecretaryEnp(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaryAssignableEnps.key() })
		},
	})
}

export function useUnassignSecretaryEnpMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { secretaryUserId: string; enpUserId: string }) =>
			secretaryAdminClient.admin.unassignSecretaryEnp(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listSecretaryAssignableEnps.key() })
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

export function useUpdateUserRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { userId: string; role: UserRole }) =>
			(
				orpcClient as {
					admin: {
						updateUserRole: (input: { userId: string; role: UserRole }) => Promise<unknown>
					}
				}
			).admin.updateUserRole(input),
		onSuccess: async () => {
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

export function useAdminSubOrgsQuery() {
	return useQuery<SubOrg[]>({
		...api.admin.listSubOrgs.queryOptions({
			staleTime: 30 * 1000,
		}),
	})
}

export function useCreateAdminSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			ownerUserId: string
			name: string
			kind: "personal" | "firm"
			createOnDoconchain?: boolean
			address?: string
			subOrganizationTypeName?: string
			doconchainSubOrgUuid?: string
			photo?: { base64: string; fileName: string; mimeType: string }
		}) =>
			(
				orpcClient as {
					admin: {
						createSubOrg: (input: {
							ownerUserId: string
							name: string
							kind: "personal" | "firm"
							createOnDoconchain?: boolean
							address?: string
							subOrganizationTypeName?: string
							doconchainSubOrgUuid?: string
							photo?: { base64: string; fileName: string; mimeType: string }
						}) => Promise<SubOrg>
					}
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
		mutationFn: async (input: {
			id: string
			name?: string
			doconchainSubOrgUuid?: string | null
			doconchainClientKey?: string | null
			doconchainClientSecret?: string | null
		}) =>
			(
				orpcClient as {
					admin: {
						updateSubOrg: (input: {
							id: string
							name?: string
							doconchainSubOrgUuid?: string | null
							doconchainClientKey?: string | null
							doconchainClientSecret?: string | null
						}) => Promise<SubOrg>
					}
				}
			).admin.updateSubOrg(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
		},
	})
}

export function useSoftDeleteAdminSubOrgMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { subOrgId: string }) =>
			(
				orpcClient as {
					admin: {
						softDeleteSubOrg: (input: {
							subOrgId: string
						}) => Promise<{ ok: true; subOrgId: string }>
					}
				}
			).admin.softDeleteSubOrg(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getDoconchainOrgCredits.key() })
		},
	})
}

export function useDoconchainOrgCreditsQuery() {
	return useQuery({
		...api.admin.getDoconchainOrgCredits.queryOptions({
			staleTime: 30 * 1000,
		}),
		retry: 1,
		refetchOnWindowFocus: false,
	})
}

export function useTransferDoconchainCreditsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { subOrgId: string; credits: number }) =>
			(
				orpcClient as {
					admin: {
						transferDoconchainCredits: (input: { subOrgId: string; credits: number }) => Promise<{
							ok: true
							subOrgId: string
							doconchainSubOrgUuid: string
							transferredCredits: number
							remainingParentCredits: number | null
						}>
					}
				}
			).admin.transferDoconchainCredits(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.getDoconchainOrgCredits.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
		},
	})
}

export function useAddDoconchainMemberMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			subOrgId: string
			email: string
			firstName: string
			lastName: string
			role: "Member" | "Admin"
		}) =>
			(
				orpcClient as {
					admin: {
						addDoconchainMember: (input: {
							subOrgId: string
							email: string
							firstName: string
							lastName: string
							role: "Member" | "Admin"
						}) => Promise<{
							ok: true
							subOrgId: string
							doconchainOrganizationId: string
							email: string
							message: string | null
							action: "moved" | "joined" | "invited"
							qlegalMembership: "updated" | "already_in_sub_org" | "not_qlegal_enp"
							qlegalUserId: string | null
							previousSubOrgId: string | null
						}>
					}
				}
			).admin.addDoconchainMember(input),
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listFirmEnps.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getFirmDashboard.key() })
			await queryClient.invalidateQueries({ queryKey: api.appointment.searchDirectory.key() })
			await queryClient.invalidateQueries({
				queryKey: api.admin.listDoconchainSubOrgMembers.key({
					input: { subOrgId: variables.subOrgId },
				}),
			})
		},
	})
}

export function useDoconchainSubOrgMembersQuery(subOrgId: string | null | undefined) {
	return useQuery<AdminListDoconchainSubOrgMembersResult>({
		...api.admin.listDoconchainSubOrgMembers.queryOptions({
			input: { subOrgId: subOrgId ?? "" },
			staleTime: 30 * 1000,
			enabled: Boolean(subOrgId),
		}),
	})
}

export function useMoveDoconchainMemberToParentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			subOrgId: string
			memberId: string
			email?: string
			role?: "Member" | "Admin" | "Owner"
		}) =>
			(
				orpcClient as {
					admin: {
						moveDoconchainMemberToParent: (input: {
							subOrgId: string
							memberId: string
							email?: string
							role?: "Member" | "Admin" | "Owner"
						}) => Promise<{
							ok: true
							subOrgId: string
							memberId: string
							email: string | null
							parentOrganizationId: string
							qlegalMembership?: "restored_previous_sub_org" | "not_in_firm" | "not_qlegal_enp"
							restoredSubOrgId?: string | null
							message: string | null
						}>
					}
				}
			).admin.moveDoconchainMemberToParent(input),
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listSubOrgs.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listFirmEnps.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getFirmDashboard.key() })
			await queryClient.invalidateQueries({ queryKey: api.appointment.searchDirectory.key() })
			await queryClient.invalidateQueries({
				queryKey: api.admin.listDoconchainSubOrgMembers.key({
					input: { subOrgId: variables.subOrgId },
				}),
			})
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
