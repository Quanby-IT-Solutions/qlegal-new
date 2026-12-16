import { mapHypervergeTxnToAdminStatus } from "../../onboarding/lib/map-hyperverge-admin-status"
import { shouldIncludeIdentityAuditTxn } from "./admin-identity-status"

/** Manila is UTC+8 year-round. The 7-day window uses that calendar, not the server zone. */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export type IdentityAuditKycStats = {
	inProgress: number
	startedLast7Days: number
	startedOlder: number
	approved: number
	autoDeclined: number
	manuallyApproved: number
	manuallyDeclined: number
}

export type IdentityAuditKycStatsRow = {
	dbStatus: "started" | "success" | "fail" | "needs_review"
	rawResponseJson: unknown
	createdAt: Date
	userVerified: boolean
}

export function emptyIdentityAuditKycStats(): IdentityAuditKycStats {
	return {
		inProgress: 0,
		startedLast7Days: 0,
		startedOlder: 0,
		approved: 0,
		autoDeclined: 0,
		manuallyApproved: 0,
		manuallyDeclined: 0,
	}
}

export function startOfManilaDay(now: Date): Date {
	const manila = new Date(now.getTime() + MANILA_OFFSET_MS)
	return new Date(
		Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate()) - MANILA_OFFSET_MS
	)
}

/**
 * Count identity-audit statuses the same way `listIdentityAudits` does:
 * map HyperVerge rows, drop liveness and stale unfinished starts, then bucket.
 * `in_progress` means KYC was started and HyperVerge has no decision yet.
 */
export function countIdentityAuditKycStats(
	rows: readonly IdentityAuditKycStatsRow[],
	now: Date
): IdentityAuditKycStats {
	const recentStart = new Date(startOfManilaDay(now).getTime() - 6 * DAY_MS)
	const stats = emptyIdentityAuditKycStats()

	for (const row of rows) {
		const adminStatus = mapHypervergeTxnToAdminStatus(row.dbStatus, row.rawResponseJson)
		if (
			!shouldIncludeIdentityAuditTxn({
				workflowRaw: row.rawResponseJson,
				adminStatus,
				userVerified: row.userVerified,
			})
		) {
			continue
		}

		switch (adminStatus) {
			case "in_progress":
				stats.inProgress += 1
				if (row.createdAt >= recentStart) stats.startedLast7Days += 1
				else stats.startedOlder += 1
				break
			case "approved":
				stats.approved += 1
				break
			case "rejected":
				stats.autoDeclined += 1
				break
			case "manually_approved":
				stats.manuallyApproved += 1
				break
			case "manually_declined":
				stats.manuallyDeclined += 1
				break
			default:
				break
		}
	}

	return stats
}
