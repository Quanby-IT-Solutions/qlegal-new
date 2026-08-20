"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	ListPlatformTokenSupplyRequestsResult,
	PlatformInventory,
	PlatformTokenSupplyRequest,
	WarehouseInventory,
	WarehouseSupplyResult,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = () => (orpcClient as any).warehouseTokens

export const warehouseInventoryQueryKey = ["warehouse-tokens", "inventory"] as const
export const warehouseSupplyRequestsQueryKey = ["warehouse-tokens", "requests"] as const
export const platformInventoryQueryKey = ["warehouse-tokens", "platform"] as const
export const platformSupplyRequestsQueryKey = ["warehouse-tokens", "platform-requests"] as const

export function useWarehouseInventoryQuery(enabled = true) {
	return useQuery<WarehouseInventory>({
		queryKey: warehouseInventoryQueryKey,
		queryFn: () => api().getWarehouseInventory() as Promise<WarehouseInventory>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useStockWarehouseMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { tokens: number }) =>
			api().stockWarehouse(input) as Promise<WarehouseInventory>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: warehouseInventoryQueryKey })
			void queryClient.invalidateQueries({ queryKey: warehouseSupplyRequestsQueryKey })
		},
	})
}

export function useDirectSupplyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { tokens: number }) =>
			api().directSupply(input) as Promise<WarehouseSupplyResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: warehouseInventoryQueryKey })
			void queryClient.invalidateQueries({ queryKey: warehouseSupplyRequestsQueryKey })
			void queryClient.invalidateQueries({ queryKey: platformInventoryQueryKey })
		},
	})
}

export function useWarehouseSupplyRequestsQuery(enabled = true) {
	return useQuery<ListPlatformTokenSupplyRequestsResult>({
		queryKey: warehouseSupplyRequestsQueryKey,
		queryFn: () =>
			api().listSupplyRequests({ limit: 100 }) as Promise<ListPlatformTokenSupplyRequestsResult>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useApproveSupplyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string }) =>
			api().approveSupply(input) as Promise<WarehouseSupplyResult>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: warehouseInventoryQueryKey })
			void queryClient.invalidateQueries({ queryKey: warehouseSupplyRequestsQueryKey })
			void queryClient.invalidateQueries({ queryKey: platformInventoryQueryKey })
			void queryClient.invalidateQueries({ queryKey: platformSupplyRequestsQueryKey })
		},
	})
}

export function useRejectSupplyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestId: string; reason?: string }) =>
			api().rejectSupply(input) as Promise<PlatformTokenSupplyRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: warehouseSupplyRequestsQueryKey })
			void queryClient.invalidateQueries({ queryKey: platformSupplyRequestsQueryKey })
		},
	})
}

export function usePlatformInventoryQuery(enabled = true) {
	return useQuery<PlatformInventory>({
		queryKey: platformInventoryQueryKey,
		queryFn: () => api().getPlatformInventory() as Promise<PlatformInventory>,
		enabled,
		staleTime: 15 * 1000,
	})
}

export function useCreatePlatformSupplyRequestMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { requestedTokens: number }) =>
			api().createSupplyRequest(input) as Promise<PlatformTokenSupplyRequest>,
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: platformInventoryQueryKey })
			void queryClient.invalidateQueries({ queryKey: platformSupplyRequestsQueryKey })
		},
	})
}

export function usePlatformSupplyRequestsQuery(enabled = true) {
	return useQuery<ListPlatformTokenSupplyRequestsResult>({
		queryKey: platformSupplyRequestsQueryKey,
		queryFn: () => api().listMySupplyRequests() as Promise<ListPlatformTokenSupplyRequestsResult>,
		enabled,
		staleTime: 15 * 1000,
	})
}
