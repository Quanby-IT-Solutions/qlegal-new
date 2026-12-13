import type { Route } from "next"

export type EnpPerformanceLogsHrefInput = {
	enpUserId: string
	from: string
	to: string
	enpName?: string | null
}

/** Notarization Logs URL for an ENP ranking row (completed acts in the ranking window). */
export function enpPerformanceLogsHref(input: EnpPerformanceLogsHrefInput): Route {
	const params = new URLSearchParams()
	params.set("enpUserId", input.enpUserId)
	params.set("from", input.from)
	params.set("to", input.to)
	params.set("completionStatus", "completed")
	const name = input.enpName?.trim()
	if (name) params.set("enpName", name)
	return `/admin/notarization-logs?${params.toString()}` as Route
}
