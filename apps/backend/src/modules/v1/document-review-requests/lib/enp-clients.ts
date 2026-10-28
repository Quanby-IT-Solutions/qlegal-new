import { and, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm"

import type { EnpClient } from "@repo/contracts"
import { appointments, clientProfiles, documentReviewRequests, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"

/** Shared client predicate used by both the suggestion list and upload authorization. */
function enpClientBase(enpUserId: string): SQL {
	return and(ne(clientProfiles.userId, enpUserId), isNull(users.deletedAt))!
}

/** Clients with an existing relationship to the ENP or membership in their firm. */
async function enpClientRelationshipScope(enpUserId: string): Promise<SQL> {
	const firmSubOrgId = await firmSubOrgIdForEnpUser(enpUserId)
	const pastReviewClients = db
		.selectDistinct({ id: documentReviewRequests.clientUserId })
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.enpUserId, enpUserId))
	const pastAppointmentClients = db
		.selectDistinct({ id: appointments.clientUserId })
		.from(appointments)
		.where(eq(appointments.enpUserId, enpUserId))

	return or(
		inArray(clientProfiles.userId, pastReviewClients),
		inArray(clientProfiles.userId, pastAppointmentClients),
		firmSubOrgId ? eq(clientProfiles.firmSubOrgId, firmSubOrgId) : undefined
	)!
}

/**
 * An exact full-email match is allowed for a new client. The caller must provide the
 * same email again when uploading so an arbitrary client id cannot bypass this rule.
 */
async function enpClientScope(enpUserId: string, exactEmail?: string): Promise<SQL> {
	const relationshipScope = await enpClientRelationshipScope(enpUserId)
	const exactEmailScope = exactEmail
		? sql`lower(${users.email}) = ${exactEmail.trim().toLowerCase()}`
		: undefined
	return and(
		enpClientBase(enpUserId),
		exactEmailScope ? or(relationshipScope, exactEmailScope) : relationshipScope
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
		.where(and(await enpClientScope(enpUserId, query || undefined), search))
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
	clientUserId: string,
	clientEmail?: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: clientProfiles.userId })
		.from(clientProfiles)
		.innerJoin(users, eq(users.id, clientProfiles.userId))
		.where(
			and(
				eq(clientProfiles.userId, clientUserId),
				await enpClientScope(enpUserId, clientEmail?.trim() || undefined)
			)
		)
		.limit(1)
	return Boolean(row)
}
