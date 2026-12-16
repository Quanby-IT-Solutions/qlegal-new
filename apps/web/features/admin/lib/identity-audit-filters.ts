export const IDENTITY_AUDIT_STATUS_FILTERS = [
	"all",
	"needs_review",
	"in_progress",
	"pending",
	"approved",
	"manually_approved",
	"rejected",
	"manually_declined",
	"expired",
	"not_started",
] as const

export type IdentityAuditStatusFilter = (typeof IDENTITY_AUDIT_STATUS_FILTERS)[number]

const WAITING_STATUSES = ["needs_review", "in_progress", "pending"] as const

export function parseIdentityAuditStatus(value: string | null): IdentityAuditStatusFilter {
	if (value && (IDENTITY_AUDIT_STATUS_FILTERS as readonly string[]).includes(value)) {
		return value as IdentityAuditStatusFilter
	}
	return "all"
}

/** Queue tab that can show `status` without the list resetting the filter. */
export function identityAuditQueueForStatus(status: IdentityAuditStatusFilter): "waiting" | "all" {
	if (status === "all" || (WAITING_STATUSES as readonly string[]).includes(status)) return "waiting"
	return "all"
}

export function sortIdentityAuditsNewestFirst<T extends { submittedAt: string }>(
	rows: readonly T[]
): T[] {
	return rows.toSorted((a, b) =>
		a.submittedAt < b.submittedAt ? 1 : a.submittedAt > b.submittedAt ? -1 : 0
	)
}
