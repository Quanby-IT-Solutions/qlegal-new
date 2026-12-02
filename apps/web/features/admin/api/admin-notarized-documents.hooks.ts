"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	AdminBackfillNotarizedDocumentInput,
	AdminBackfillNotarizedDocumentResult,
	AdminBackfillNotarizedDocumentsBatchInput,
	AdminBackfillNotarizedDocumentsBatchResult,
	AdminListNotarizedDocumentsInput,
	AdminListNotarizedDocumentsResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminNotarizedDocumentBackfillsQuery(input: AdminListNotarizedDocumentsInput) {
	return useQuery<AdminListNotarizedDocumentsResult>({
		...api.admin.listNotarizedDocumentBackfills.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useAdminBackfillNotarizedDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: AdminBackfillNotarizedDocumentInput) =>
			(
				orpcClient as {
					admin: {
						backfillNotarizedDocument: (
							input: AdminBackfillNotarizedDocumentInput
						) => Promise<AdminBackfillNotarizedDocumentResult>
					}
				}
			).admin.backfillNotarizedDocument(input),
		onSettled: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listNotarizedDocumentBackfills.key(),
			})
		},
	})
}

export function useAdminBackfillNotarizedDocumentsBatchMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: AdminBackfillNotarizedDocumentsBatchInput) =>
			(
				orpcClient as {
					admin: {
						backfillNotarizedDocumentsBatch: (
							input: AdminBackfillNotarizedDocumentsBatchInput
						) => Promise<AdminBackfillNotarizedDocumentsBatchResult>
					}
				}
			).admin.backfillNotarizedDocumentsBatch(input),
		onSettled: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.admin.listNotarizedDocumentBackfills.key(),
			})
		},
	})
}
