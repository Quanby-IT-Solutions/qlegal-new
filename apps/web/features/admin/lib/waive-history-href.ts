import type { Route } from "next"

/** Per-ENP waive history path for the current portal (accounting or admin). */
export function waiveHistoryHref(userId: string, pathname: string | null): Route {
	const base = pathname?.startsWith("/accounting") ? "/accounting" : "/admin"
	return `${base}/waive-requests/${encodeURIComponent(userId)}` as Route
}
