import { eq, isNull, or, sql, type SQL } from "drizzle-orm"

import { appointments, clientTokenLedger } from "@repo/db/schema"

/**
 * Only charges on sessions in this status are billed by default; cancelled, declined and upcoming
 * sessions are left out until they end (charges without a session always count).
 */
export const BILLABLE_APPOINTMENT_STATUS = "ended" as const

/**
 * Date a charge is billed on: the session date, so a fee paid ahead of a session lands in the
 * session's period; charges without a session use the time they were made.
 */
export const qreditUsageBillableAt = sql`coalesce(${appointments.scheduledAt}, ${clientTokenLedger.createdAt})`

/**
 * Default Accounting / ENP usage rule: unfinished sessions are excluded; ledger rows with no
 * appointment (KYC, hearings, storage) still count.
 */
export function qreditUsageEndedSessionFilter(): SQL {
	return or(isNull(appointments.id), eq(appointments.status, BILLABLE_APPOINTMENT_STATUS))!
}
