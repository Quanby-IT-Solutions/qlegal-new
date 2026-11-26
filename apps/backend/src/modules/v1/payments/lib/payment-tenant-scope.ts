import { and, eq, exists, inArray, or, sql, type SQL } from "drizzle-orm"

import { appointments, enpProfiles, paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** T-014: refused when a firm admin acts on a payment outside their enterprise. */
export const PAYMENT_SCOPE_MESSAGE = "You can only manage payments for your own enterprise."

/**
 * T-014: a payment is in a firm admin's scope when its appointment's ENP belongs to an org in
 * that scope: their practice org (legacy ENPs sit on the firm) or their firm (firm_sub_org_id).
 * Correlated on `payment_intents`, so use it in a query over that table.
 */
export function paymentInSubOrgScope(subOrgIds: string[]): SQL {
	return exists(
		db
			.select({ one: sql`1` })
			.from(appointments)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, appointments.enpUserId))
			.where(
				and(
					eq(appointments.id, paymentIntents.appointmentId),
					or(inArray(enpProfiles.subOrgId, subOrgIds), inArray(enpProfiles.firmSubOrgId, subOrgIds))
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
