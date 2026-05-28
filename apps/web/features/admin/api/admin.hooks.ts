import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminRegistryOversightEntry,
	AdminUser,
	CreateMaintenanceWindowInput,
	MaintenanceWindow,
	SubOrg,
	UserRole,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminUsersQuery() {
	return useQuery<AdminUser[]>({
		...api.admin.listUsers.queryOptions({
			staleTime: 30 * 1000,
		}),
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
			await queryClient.invalidateQueries({ queryKey: api.maintenance.listForAdmin.key() })
		},
	})
}
