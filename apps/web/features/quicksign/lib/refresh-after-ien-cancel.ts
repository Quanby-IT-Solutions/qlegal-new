import type { QueryClient, QueryKey } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function startsWith(key: QueryKey, prefix: QueryKey) {
	return prefix.every((part, i) => JSON.stringify(key[i]) === JSON.stringify(part))
}

/**
 * After an IEN booking/project is cancelled, a cancelled project's GET returns 409.
 * Disable cancelled project detail queries instead of refetching them, then refresh the
 * lists (QuickSign sessions, appointments, review cards) so the cancelled item
 * shows as cancelled and no "Open IEN session" remains.
 */
const cancelledProjectIds = new Set<string>()
const cancellingProjectIds = new Map<string, number>()

/**
 * Projects cancelled in this tab. Kept separate from pending cancellations so a failed
 * request can resume polling without poisoning a project as permanently cancelled.
 */
export function markIenProjectCancelled(projectId: string | null | undefined): void {
	if (projectId?.trim()) cancelledProjectIds.add(projectId)
}

export function isIenProjectCancelled(projectId: string | null | undefined): boolean {
	return Boolean(projectId && cancelledProjectIds.has(projectId))
}

export function isIenProjectFetchBlocked(projectId: string | null | undefined): boolean {
	return Boolean(
		projectId && (cancelledProjectIds.has(projectId) || cancellingProjectIds.has(projectId))
	)
}

/** Test helper. */
export function resetCancelledIenProjects(): void {
	cancelledProjectIds.clear()
	cancellingProjectIds.clear()
}

type CancelTarget = { projectId?: string | null; appointmentId?: string | null }

function projectIdForQuery(query: { queryKey: QueryKey; state: { data: unknown } }) {
	const dataId = (query.state.data as { id?: string } | undefined)?.id
	const keyId = (query.queryKey[1] as { input?: { id?: string } } | undefined)?.input?.id
	return keyId ?? dataId
}

function projectsForTarget(queryClient: QueryClient, target: CancelTarget): Set<string> {
	const ids = new Set<string>()
	if (target.projectId) ids.add(target.projectId)
	const appointmentId = target.appointmentId
	if (!appointmentId) return ids
	const key = api.quicksign.get.key() as QueryKey
	for (const query of queryClient.getQueryCache().findAll({ queryKey: key })) {
		const data = query.state.data as
			| { id?: string; appointmentId?: string | null; cancellationAppointmentId?: string | null }
			| undefined
		if (
			data?.id &&
			(data.appointmentId === appointmentId || data.cancellationAppointmentId === appointmentId)
		) {
			ids.add(data.id)
		}
	}
	for (const query of queryClient
		.getQueryCache()
		.findAll({ queryKey: api.quicksign.key() as QueryKey })) {
		const rows = query.state.data
		if (!Array.isArray(rows)) continue
		for (const row of rows as Array<{
			id?: string
			appointmentId?: string | null
			cancellationAppointmentId?: string | null
		}>) {
			if (
				row?.id &&
				(row.appointmentId === appointmentId || row.cancellationAppointmentId === appointmentId)
			) {
				ids.add(row.id)
			}
		}
	}
	return ids
}

/** Block synchronously, then abort/settle any GET before the destructive request starts. */
export async function prepareIenCancellation(queryClient: QueryClient, target: CancelTarget) {
	const projectIds = [...projectsForTarget(queryClient, target)]
	for (const id of projectIds) {
		cancellingProjectIds.set(id, (cancellingProjectIds.get(id) ?? 0) + 1)
	}
	await queryClient.cancelQueries({
		queryKey: api.quicksign.get.key() as QueryKey,
		predicate: query => projectIds.includes(projectIdForQuery(query) ?? ""),
	})
	return { projectIds }
}

export function settleIenCancellation(
	context: { projectIds: string[] } | undefined,
	succeeded: boolean
) {
	for (const id of context?.projectIds ?? []) {
		// Commit before releasing the pending barrier: there must never be an unblocked gap.
		if (succeeded) markIenProjectCancelled(id)
		const count = (cancellingProjectIds.get(id) ?? 1) - 1
		if (count > 0) cancellingProjectIds.set(id, count)
		else cancellingProjectIds.delete(id)
	}
}

/** A failed mutation must wake observers whose polling timer was suspended. */
export function rollbackIenCancellation(
	queryClient: QueryClient,
	context: { projectIds: string[] } | undefined
) {
	settleIenCancellation(context, false)
	void queryClient.invalidateQueries({
		queryKey: api.quicksign.get.key() as QueryKey,
		predicate: query => {
			const id = projectIdForQuery(query)
			return Boolean(id && context?.projectIds.includes(id) && !isIenProjectFetchBlocked(id))
		},
	})
}

export async function refreshQueriesAfterIenCancel(
	queryClient: QueryClient,
	target: CancelTarget = {}
) {
	for (const id of projectsForTarget(queryClient, target)) markIenProjectCancelled(id)
	const projectDetailKey = api.quicksign.get.key() as QueryKey
	// Do not remove a live query: its mounted observers retain their old options/timer
	// and can reattach/refetch before React commits new options. Keep it disabled until
	// navigation unmounts it; only evict inactive details for the cancelled project.
	const cancelledDetail = {
		queryKey: projectDetailKey,
		predicate: (query: { queryKey: QueryKey; state: { data: unknown } }) =>
			isIenProjectCancelled(projectIdForQuery(query)),
	}
	await queryClient.cancelQueries(cancelledDetail)
	queryClient.removeQueries({
		queryKey: projectDetailKey,
		// TanStack "inactive" also includes mounted-but-disabled queries.
		predicate: query => query.getObserversCount() === 0 && cancelledDetail.predicate(query),
	})
	await Promise.all([
		queryClient.invalidateQueries({
			queryKey: api.quicksign.key() as QueryKey,
			predicate: query => !startsWith(query.queryKey, projectDetailKey),
		}),
		queryClient.invalidateQueries({ queryKey: api.appointment.key() as QueryKey }),
		queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() as QueryKey }),
	])
}
