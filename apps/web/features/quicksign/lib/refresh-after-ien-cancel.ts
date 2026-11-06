import type { QueryClient, QueryKey } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function startsWith(key: QueryKey, prefix: QueryKey) {
	return prefix.every((part, i) => JSON.stringify(key[i]) === JSON.stringify(part))
}

/**
 * After an IEN booking/project is cancelled, a cancelled project's GET returns 409.
 * Drop cached project detail queries instead of refetching them, then refresh the
 * lists (QuickSign sessions, appointments, review cards) so the cancelled item
 * shows as cancelled and no "Open IEN session" remains.
 */
const cancelledProjectIds = new Set<string>()

/**
 * Projects cancelled in this tab. A mounted `useQuicksignProjectQuery` re-creates its query on
 * the next render after `removeQueries`, so it must be disabled for these ids or it GETs (409).
 */
export function markIenProjectCancelled(projectId: string | null | undefined): void {
	if (projectId?.trim()) cancelledProjectIds.add(projectId)
}

export function isIenProjectCancelled(projectId: string | null | undefined): boolean {
	return Boolean(projectId && cancelledProjectIds.has(projectId))
}

/** Test helper. */
export function resetCancelledIenProjects(): void {
	cancelledProjectIds.clear()
}

type CancelTarget = { projectId?: string | null; appointmentId?: string | null }

function markCachedProjectsForAppointment(queryClient: QueryClient, appointmentId: string) {
	const key = api.quicksign.get.key() as QueryKey
	for (const query of queryClient.getQueryCache().findAll({ queryKey: key })) {
		const data = query.state.data as
			| { id?: string; appointmentId?: string | null; cancellationAppointmentId?: string | null }
			| undefined
		if (
			data?.id &&
			(data.appointmentId === appointmentId || data.cancellationAppointmentId === appointmentId)
		) {
			markIenProjectCancelled(data.id)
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
				markIenProjectCancelled(row.id)
			}
		}
	}
}

export async function refreshQueriesAfterIenCancel(
	queryClient: QueryClient,
	target: CancelTarget = {}
) {
	markIenProjectCancelled(target.projectId)
	if (target.appointmentId) markCachedProjectsForAppointment(queryClient, target.appointmentId)
	const projectDetailKey = api.quicksign.get.key() as QueryKey
	await queryClient.cancelQueries({ queryKey: projectDetailKey })
	queryClient.removeQueries({ queryKey: projectDetailKey })
	await Promise.all([
		queryClient.invalidateQueries({
			queryKey: api.quicksign.key() as QueryKey,
			predicate: query => !startsWith(query.queryKey, projectDetailKey),
		}),
		queryClient.invalidateQueries({ queryKey: api.appointment.key() as QueryKey }),
		queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() as QueryKey }),
	])
}
