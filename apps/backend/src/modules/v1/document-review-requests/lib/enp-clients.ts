import { and, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm"

import type { EnpClient } from "@repo/contracts"
import { appointments, clientProfiles, documentReviewRequests, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"

/**
 * Clients an ENP may upload documents for: anyone they already handled a request or
 * appointment for, plus clients of the ENP's firm.
 */
async function enpClientScope(enpUserId: string): Promise<SQL> {
	const firmSubOrgId = await firmSubOrgIdForEnpUser(enpUserId)
	const pastReviewClients = db
		.selectDistinct({ id: documentReviewRequests.clientUserId })
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.enpUserId, enpUserId))
	const pastAppointmentClients = db
		.selectDistinct({ id: appointments.clientUserId })
		.from(appointments)
		.where(eq(appointments.enpUserId, enpUserId))

	return and(
		ne(clientProfiles.userId, enpUserId),
		isNull(users.deletedAt),
		or(
			inArray(clientProfiles.userId, pastReviewClients),
			inArray(clientProfiles.userId, pastAppointmentClients),
			firmSubOrgId ? eq(clientProfiles.firmSubOrgId, firmSubOrgId) : undefined
		)
	)!
}

export async function listEnpClients(
	enpUserId: string,
	input: { q?: string; limit: number }
): Promise<EnpClient[]> {
	const query = input.q?.trim() ?? ""
	const pattern = query ? `%${query}%` : null
	const search = pattern
		? or(
				ilike(users.name, pattern),
				ilike(users.email, pattern),
				sql`trim(coalesce(${clientProfiles.firstName}, '') || ' ' || coalesce(${clientProfiles.lastName}, '')) ilike ${pattern}`
			)
		: undefined

	const rows = await db
		.select({
			id: users.id,
			name: users.name,
			email: users.email,
			firstName: clientProfiles.firstName,
			lastName: clientProfiles.lastName,
		})
		.from(clientProfiles)
		.innerJoin(users, eq(users.id, clientProfiles.userId))
		.where(and(await enpClientScope(enpUserId), search))
		.orderBy(users.name)
		.limit(input.limit)

	return rows.map(row => {
		const profileName = [row.firstName, row.lastName].filter(Boolean).join(" ").trim()
		return {
			id: row.id,
			name: profileName || row.name || row.email,
			email: row.email,
		}
	})
}

export async function enpCanUploadForClient(
	enpUserId: string,
	clientUserId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: clientProfiles.userId })
		.from(clientProfiles)
		.innerJoin(users, eq(users.id, clientProfiles.userId))
		.where(and(eq(clientProfiles.userId, clientUserId), await enpClientScope(enpUserId)))
		.limit(1)
	return Boolean(row)
}
