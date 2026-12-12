import * as React from "react"
import { useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query"

import type {
	AppointmentEdstDocument,
	AppointmentEdstDocumentsResponse,
	UpdateAppointmentDocumentEdst,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import {
	sessionStartBlockedByEdstQueryState,
	sessionStartBlockedByUnreviewedDetailsQueryState,
} from "@/features/edst/lib/edst-session-start-gate"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see `api` above
const client = orpcClient as any

/** eDST receipts are edited from the appointment page or, for IEN uploads, the upload page. */
export type EdstDocumentsSource = "appointment" | "documentReviewRequest"

export function useEdstDocumentsQuery(
	source: EdstDocumentsSource,
	id: string,
	options?: { enabled?: boolean }
) {
	const queryClient = useQueryClient()
	const enabled = options?.enabled ?? true

	// `editable` is computed on the server from the appointment/review status. The list can be
	// fetched while the quote is still unpaid (editable: false). The appointment and review
	// queries on the page are refreshed by polling and sockets; when either one's status
	// changes, re-read the eDST list too so the inputs unlock without a page reload.
	React.useEffect(() => {
		if (!enabled || !id) return
		const readStatus = (query: Query): string | null => {
			const key = query.queryKey as readonly unknown[]
			const path = Array.isArray(key[0]) ? (key[0] as unknown[]) : []
			const isAppointment = path[0] === "appointment" && path[1] === "get"
			const isReview = path[0] === "documentReviewRequest" && path[1] === "get"
			if (!isAppointment && !isReview) return null
			const data = query.state.data as
				| {
						status?: unknown
						id?: unknown
						approvedAppointmentId?: unknown
						quoteAppointmentId?: unknown
				  }
				| undefined
			if (!data || typeof data.status !== "string") return null
			const related =
				source === "appointment"
					? isAppointment
						? data.id === id
						: data.approvedAppointmentId === id || data.quoteAppointmentId === id
					: isReview && data.id === id
			return related ? data.status : null
		}
		const cache = queryClient.getQueryCache()
		const statuses = new Map<string, string>()
		for (const query of cache.getAll()) {
			const status = readStatus(query)
			if (status !== null) statuses.set(query.queryHash, status)
		}
		return cache.subscribe(event => {
			if (event.type !== "updated" && event.type !== "added") return
			const status = readStatus(event.query)
			if (status === null) return
			const cacheKey = event.query.queryHash
			const previous = statuses.get(cacheKey)
			statuses.set(cacheKey, status)
			if (previous === undefined || previous === status) return
			void queryClient.invalidateQueries({
				queryKey:
					source === "appointment"
						? api.appointment.listEdstDocuments.key({ input: { id } })
						: api.documentReviewRequest.listEdstDocuments.key({ input: { id } }),
			})
		})
	}, [enabled, id, queryClient, source])

	return useQuery<AppointmentEdstDocumentsResponse>({
		...api[source].listEdstDocuments.queryOptions({ input: { id } }),
		enabled,
		staleTime: 30 * 1000,
		// editable depends on the appointment/review status. A list cached while the quote
		// was unpaid says editable: false, so re-read it whenever the card (re)mounts instead
		// of leaving the eDST inputs disabled until the cache goes stale or the page reloads.
		refetchOnMount: "always",
	})
}

/** True while eDST data is loading/failed, or stamps exist without a saved BIR receipt. */
export function useSessionStartBlockedByEdst(
	source: EdstDocumentsSource,
	id: string | null | undefined,
	enabled: boolean
) {
	const queryEnabled = enabled && Boolean(id)
	const query = useEdstDocumentsQuery(source, id ?? "", {
		enabled: queryEnabled,
	})
	return sessionStartBlockedByEdstQueryState({
		enabled: queryEnabled,
		hasData: Boolean(query.data),
		documents: query.data?.documents,
	})
}

/**
 * SE-1: true while eDST data is loading/failed, stamped documents exist and the assigned
 * ENP has not saved View Details (`detailsReviewedAt` empty), or a receipt is still unsaved.
 */
export function useSessionStartBlockedByUnreviewedDetails(
	source: EdstDocumentsSource,
	id: string | null | undefined,
	enabled: boolean,
	detailsReviewedAt: string | null | undefined
) {
	const queryEnabled = enabled && Boolean(id)
	const query = useEdstDocumentsQuery(source, id ?? "", {
		enabled: queryEnabled,
	})
	return sessionStartBlockedByUnreviewedDetailsQueryState({
		enabled: queryEnabled,
		hasData: Boolean(query.data),
		documents: query.data?.documents,
		detailsReviewedAt,
	})
}

function stampDetailsReviewedAt<T extends { detailsReviewedAt?: string | null }>(
	previous: T | undefined
): T | undefined {
	if (!previous) return previous
	if (previous.detailsReviewedAt) return previous
	return { ...previous, detailsReviewedAt: new Date().toISOString() }
}

export function useUpdateEdstDocumentMutation(source: EdstDocumentsSource) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateAppointmentDocumentEdst) =>
			client[source].updateDocumentEdst(input) as Promise<AppointmentEdstDocument>,
		onSuccess: (updated, input) => {
			// Patch the open eDST list immediately so Saved badges update without a full refetch wait.
			const listKey =
				source === "appointment"
					? api.appointment.listEdstDocuments.key()
					: api.documentReviewRequest.listEdstDocuments.key()
			queryClient.setQueriesData(
				{ queryKey: listKey },
				(previous: AppointmentEdstDocumentsResponse | undefined) => {
					if (!previous?.documents?.length) return previous
					return {
						...previous,
						documents: previous.documents.map(doc =>
							doc.fileObjectId === updated.fileObjectId ? updated : doc
						),
					}
				}
			)

			// SE-1 stamps `detailsReviewedAt` on save. Open IEN / Start REN read that from the
			// review or appointment query — patch + invalidate so the button unlocks without refresh.
			if (source === "appointment") {
				queryClient.setQueriesData(
					{ queryKey: api.appointment.get.key({ input: { id: input.id } }) },
					stampDetailsReviewedAt
				)
			} else {
				queryClient.setQueriesData(
					{ queryKey: api.documentReviewRequest.get.key({ input: { id: input.id } }) },
					stampDetailsReviewedAt
				)
				queryClient.setQueriesData(
					{ queryKey: api.documentReviewRequest.list.key() },
					(previous: Array<{ id: string; detailsReviewedAt?: string | null }> | undefined) => {
						if (!previous?.length) return previous
						return previous.map(row =>
							row.id === input.id ? (stampDetailsReviewedAt(row) ?? row) : row
						)
					}
				)
			}

			return Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.listEdstDocuments.key() }),
				queryClient.invalidateQueries({
					queryKey: api.documentReviewRequest.listEdstDocuments.key(),
				}),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
			])
		},
	})
}
