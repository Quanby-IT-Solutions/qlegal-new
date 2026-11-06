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
export async function refreshQueriesAfterIenCancel(queryClient: QueryClient) {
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
