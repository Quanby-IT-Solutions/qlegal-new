import { and, eq, exists, inArray, isNull, or, sql, type SQL } from "drizzle-orm"

import { appointments, enpProfiles, paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** T-014: refused when a firm admin acts on a payment outside their enterprise. */
export const PAYMENT_SCOPE_MESSAGE = "You can only manage payments for your own enterprise."

/**
 * T-014: a payment is in a firm admin's scope when its appointment was booked under a firm in that
 * scope: `appointments.enp_firm_sub_org_id` (the firm snapshot at booking time, so a notary who
 * later transfers firms does not carry their history with them). Legacy pre-T-014 appointments
 * with no snapshot fall back to the appointment workspace or the ENP's practice org — never the
 * ENP's current `firm_sub_org_id`. Payments without an appointment are never in a firm's scope.
 * Correlated on `payment_intents`, so use it in a query over that table.
 */
export function paymentInSubOrgScope(subOrgIds: string[]): SQL {
	return exists(
		db
			.select({ one: sql`1` })
			.from(appointments)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, appointments.enpUserId))
			.where(
				and(
					eq(appointments.id, paymentIntents.appointmentId),
					or(
						inArray(appointments.enpFirmSubOrgId, subOrgIds),
						and(
							isNull(appointments.enpFirmSubOrgId),
							or(
								inArray(appointments.workspaceSubOrgId, subOrgIds),
								inArray(enpProfiles.subOrgId, subOrgIds)
							)
						)
					)
				)
			)
	)
}

export async function isPaymentInSubOrgScope(
	paymentIntentId: string,
	subOrgIds: string[]
): Promise<boolean> {
	if (subOrgIds.length === 0) return false
	const [row] = await db
		.select({ id: paymentIntents.id })
		.from(paymentIntents)
		.where(and(eq(paymentIntents.id, paymentIntentId), paymentInSubOrgScope(subOrgIds)))
		.limit(1)
	return Boolean(row)
}
