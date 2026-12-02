import type { Enterprise, EnterpriseClient, EnterpriseLinkImpact } from "@repo/contracts"

/** Destructive text on a light destructive fill (T-014 contrast pairs 25/32/53). */
export const DESTRUCTIVE_TEXT = "text-red-700 dark:text-red-300"

const MANILA_DATE_TIME = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Manila",
	day: "numeric",
	month: "short",
	year: "numeric",
	hour: "numeric",
	minute: "2-digit",
	hour12: true,
})

const MANILA_DATE = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Manila",
	day: "numeric",
	month: "short",
	year: "numeric",
})

/** `24 Nov 2026, 11:20 AM` in Asia/Manila. */
export function formatManilaDateTime(iso: string | null | undefined): string {
	if (!iso) return "—"
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return "—"
	return MANILA_DATE_TIME.format(date).replace(/\b(am|pm)\b/, match => match.toUpperCase())
}

/** `24 Nov 2026` in Asia/Manila. */
export function formatManilaDate(iso: string | null | undefined): string {
	if (!iso) return "—"
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return "—"
	return MANILA_DATE.format(date)
}

export function plural(count: number, one: string, many = `${one}s`): string {
	return `${count} ${count === 1 ? one : many}`
}

export function enterpriseTagLabel(tag: Enterprise["tag"]): string {
	if (!tag) return "—"
	return tag.charAt(0).toUpperCase() + tag.slice(1)
}

/** Date column copy for the clients table (§5.2). */
export function clientDateLabel(row: EnterpriseClient): string {
	if (row.status === "joined") return formatManilaDateTime(row.acceptedAt ?? row.createdAt)
	if (row.status === "expired") return `Expired ${formatManilaDate(row.expiresAt)}`
	if (row.status === "revoked") return `Revoked ${formatManilaDateTime(row.revokedAt)}`
	return formatManilaDateTime(row.createdAt)
}

export function clientStatusLabel(status: EnterpriseClient["status"]): string {
	return status.charAt(0).toUpperCase() + status.slice(1)
}

export function clientsSummary(rows: EnterpriseClient[]): string {
	const count = (status: EnterpriseClient["status"]) => rows.filter(r => r.status === status).length
	const parts = [`${count("joined")} joined`, `${count("pending")} pending`]
	const expired = count("expired")
	if (expired) parts.push(`${expired} expired`)
	const revoked = count("revoked")
	if (revoked) parts.push(`${revoked} revoked`)
	return parts.join(" · ")
}

/** Change parent impact sentence (§4.3 / copy table). */
export function linkImpactSentence(impact: EnterpriseLinkImpact): string {
	if (impact.parentId && impact.parentName) {
		return `${plural(impact.clientCount, "client")} of ${impact.parentName} will be able to choose ${plural(impact.notaryCount, "notary", "notaries")} from ${impact.childName}.`
	}
	const from = impact.currentParentName ?? "its parent"
	return `${impact.childName} will leave ${from}. ${plural(impact.clientCount, "client")} of ${from} will no longer see ${plural(impact.notaryCount, "notary", "notaries")} from ${impact.childName} for new requests.`
}

export function inFlightTotal(impact: { inFlight: { appointments: number; reviews: number } }) {
	return impact.inFlight.appointments + impact.inFlight.reviews
}

/** Unlink / leave warning (copy table). */
export function unlinkWarning(total: number): string {
	const jobs = total === 1 ? "This 1 job" : `These ${plural(total, "job")}`
	return `${jobs} can finish. New bookings, uploads and directory listings stop as soon as you unlink.`
}

/**
 * Change parent options: active, not the node itself or its subtree, and the moved subtree must
 * still fit in 3 levels. The server re-checks every rule.
 */
export function changeParentOptions(enterprises: Enterprise[], target: Enterprise): Enterprise[] {
	const subtree = enterprises.filter(
		e => e.path === target.path || e.path.startsWith(`${target.path}/`)
	)
	const levels = (path: string) => path.split("/").filter(Boolean).length
	const extra = Math.max(0, ...subtree.map(e => levels(e.path) - levels(target.path)))
	return enterprises.filter(e => {
		if (e.status !== "active") return false
		if (subtree.some(s => s.id === e.id)) return false
		if (e.id === target.parentId) return false
		return levels(e.path) + 1 + extra <= 3
	})
}

/** `/admin/bookings`: "in_session" → "In session", "quote_sent" → "Quote sent". */
export function humanizeCode(value: string | null | undefined): string {
	if (!value) return "—"
	const words = value.replace(/[_-]+/g, " ").trim().toLowerCase()
	return words ? words.charAt(0).toUpperCase() + words.slice(1) : "—"
}

const BOOKING_STATUS_LABELS: Record<string, string> = {
	pending: "Pending",
	quote_sent: "Quote sent",
	confirmed: "Confirmed",
	in_session: "In session",
	completed: "Ended",
	cancelled: "Cancelled",
}

export function bookingStatusLabel(status: string): string {
	return BOOKING_STATUS_LABELS[status] ?? humanizeCode(status)
}

export function bookingsDescription(departmentView: boolean, parentName: string | null): string {
	if (departmentView && parentName) {
		return `Bookings between your notaries and clients of ${parentName}. You see booking details only — not the company's client list.`
	}
	return "Bookings with your enterprise's notaries, including your departments' notaries."
}
