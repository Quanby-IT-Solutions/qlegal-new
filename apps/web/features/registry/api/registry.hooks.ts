import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	EmailMonthlyNotarialBook,
	EnbAccessRequest,
	EnpLedgerSignature,
	ProtestProceedings,
	RecordIncompleteAct,
	RegistryAct,
	RegistryExportContext,
	SubmitMonthlyNotarialBook,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

import { useRegistryActingScopeInput } from "../lib/registry-acting-enp-context"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useRegistryStatsQuery(enabled: boolean) {
	const scope = useRegistryActingScopeInput()
	return useQuery({
		...api.registry.stats.queryOptions({
			input: scope,
			staleTime: 30 * 1000,
		}),
		enabled,
	})
}

const SC_SYNC_POLL_MS = 20 * 1000
const SC_SYNC_POLL_WINDOW_MS = 15 * 60 * 1000
const SC_UNSYNCED_STATUSES = new Set<RegistryAct["scStatus"]>([
	"draft",
	"pending_upload",
	"uploaded",
])

/** New book entries sync to the Supreme Court in the background; poll until they settle. */
function hasRecentUnsyncedAct(acts: RegistryAct[] | undefined): boolean {
	const cutoff = Date.now() - SC_SYNC_POLL_WINDOW_MS
	return (acts ?? []).some(
		act =>
			(act.completionStatus === "completed" || act.completionStatus === "incomplete") &&
			SC_UNSYNCED_STATUSES.has(act.scStatus) &&
			new Date(act.createdAt).getTime() >= cutoff
	)
}

export function useRegistryActsQuery(enabled: boolean) {
	const scope = useRegistryActingScopeInput()
	return useQuery({
		...api.registry.list.queryOptions({
			input: scope,
			staleTime: 30 * 1000,
		}),
		enabled,
		refetchInterval: (query: { state: { data: unknown } }) =>
			hasRecentUnsyncedAct(query.state.data as RegistryAct[] | undefined) ? SC_SYNC_POLL_MS : false,
	})
}

export function useLedgerSignatureQuery(enabled = true) {
	const scope = useRegistryActingScopeInput()
	return useQuery<EnpLedgerSignature>({
		...api.registry.getLedgerSignature.queryOptions({
			input: scope,
			staleTime: 5 * 60 * 1000,
		}),
		enabled,
	})
}

export function useRegistryExportContextQuery(enabled = true) {
	const scope = useRegistryActingScopeInput()
	return useQuery<RegistryExportContext>({
		...api.registry.exportContext.queryOptions({
			input: scope,
			staleTime: 60 * 60 * 1000,
		}),
		enabled,
	})
}

export function useSaveLedgerSignatureMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (imageData: string | null): Promise<EnpLedgerSignature> =>
			(orpcClient as any).registry.saveLedgerSignature({ imageData, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.registry.getLedgerSignature.key() })
		},
	})
}

export function useEmailMonthlyNotarialBookMutation() {
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: EmailMonthlyNotarialBook) =>
			(orpcClient as any).registry.emailMonthlyNotarialBook({ ...input, ...scope }),
	})
}

export function useSubmitMonthlyNotarialBookMutation() {
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: SubmitMonthlyNotarialBook) =>
			(orpcClient as any).registry.submitMonthlyNotarialBook({ ...input, ...scope }),
	})
}

export function useRegistryBulkScSyncMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (actIds: string[]) => {
			const result = await (orpcClient as any).registry.bulkScSync({ actIds, ...scope })
			const failed = (result?.results ?? []).filter(
				(r: { success: boolean }) => !r.success
			) as Array<{ actId: string; error: string | null }>
			if (failed.length === actIds.length) {
				const msg = failed.find(r => r.error?.trim())?.error?.trim()
				throw new Error(msg || "SC sync failed")
			}
			return result
		},
		onSettled: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.registry.list.key(),
			})
		},
	})
}

export function useRegistryRefreshNotarizedDocumentMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (actId: string) =>
			(orpcClient as any).registry.refreshNotarizedDocument({ id: actId, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.registry.list.key(),
			})
		},
	})
}

export function useRecordIncompleteActMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: RecordIncompleteAct) =>
			(orpcClient as any).registry.recordIncompleteAct({ ...input, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
		},
	})
}

export function useVoidRegistryActMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: { actId: string; reason: string }) =>
			(orpcClient as any).registry.voidAct({ id: input.actId, reason: input.reason, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.stats.key() })
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		},
	})
}

export function useEnbAccessRequestsQuery(enabled = true) {
	const scope = useRegistryActingScopeInput()
	return useQuery<EnbAccessRequest[]>({
		...api.registry.listEnbAccessRequests.queryOptions({
			input: scope,
			staleTime: 30_000,
			refetchOnWindowFocus: true,
		}),
		enabled,
		refetchInterval: query => {
			const rows = query.state.data as EnbAccessRequest[] | undefined
			if (
				!rows?.some(
					row =>
						row.requesterPaymentMethod === "online" &&
						row.outcome === "pending" &&
						row.ctcPaymentStatus !== "succeeded"
				)
			) {
				return false
			}
			return 2_000
		},
	})
}

export function useCreateEnbAccessRequestMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: Record<string, unknown>) =>
			(orpcClient as any).registry.createEnbAccessRequest({ ...input, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.listEnbAccessRequests.key() })
		},
	})
}

export function useDecideEnbAccessRequestMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: Record<string, unknown>) =>
			(orpcClient as any).registry.decideEnbAccessRequest({ ...input, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.listEnbAccessRequests.key() })
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		},
	})
}

export function useSendCtcQuoteMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: { id: string; feePhp: number }) =>
			(orpcClient as any).registry.sendCtcQuote({ ...input, ...scope }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.registry.listEnbAccessRequests.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
		},
	})
}

export function useProtestProceedingsQuery(registryActId: string) {
	const scope = useRegistryActingScopeInput()
	return useQuery<ProtestProceedings | null>({
		queryKey: [
			...api.registry.getProtestProceedings.key({ input: { id: registryActId, ...scope } }),
		],
		queryFn: () =>
			(orpcClient as any).registry.getProtestProceedings({ id: registryActId, ...scope }),
		enabled: Boolean(registryActId),
	})
}

export function useUpsertProtestProceedingsMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (input: Record<string, unknown>) =>
			(orpcClient as any).registry.upsertProtestProceedings({ ...input, ...scope }),
		onSuccess: async (_data, variables) => {
			const actId = (variables as { registryActId?: string }).registryActId
			if (actId) {
				await queryClient.invalidateQueries({
					queryKey: api.registry.getProtestProceedings.key({
						input: { id: actId, ...scope },
					}),
				})
			}
		},
	})
}

export function useUpgradeRegistryStorageMutation() {
	const queryClient = useQueryClient()
	const scope = useRegistryActingScopeInput()
	return useMutation({
		mutationFn: async (actId: string) =>
			(orpcClient as any).registry.upgradeStorage({ id: actId, ...scope }),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.registry.list.key() }),
				queryClient.invalidateQueries({ queryKey: ["tokens"] }),
			])
		},
	})
}
