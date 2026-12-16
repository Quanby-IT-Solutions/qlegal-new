import { and, eq, ilike, isNull, ne, or, sql, type SQL } from "drizzle-orm"

import {
	resolveEnpClientDisplayName,
	sanitizeSigningNamePart,
	type EnpClient,
} from "@repo/contracts"
import { clientProfiles, userIdentityNames, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type EnpClientActiveContext = "personal" | "firm" | null | undefined

/** Registered clients the ENP may suggest / upload for (any client profile except self). */
function enpClientBase(enpUserId: string): SQL {
	return and(ne(clientProfiles.userId, enpUserId), isNull(users.deletedAt))!
}

/**
 * Clients the ENP may suggest / upload for.
 * Any registered client may be found by name or email — prior appointments, invite
 * directory, and firm membership are not required.
 */
export async function listEnpClients(
	enpUserId: string,
	input: { q?: string; limit: number },
	_activeContext?: EnpClientActiveContext
): Promise<EnpClient[]> {
	void _activeContext
	const query = input.q?.trim() ?? ""
	const pattern = query ? `%${query}%` : null
	const search = pattern
		? or(
				ilike(users.name, pattern),
				ilike(users.email, pattern),
				ilike(clientProfiles.firstName, pattern),
				ilike(clientProfiles.middleName, pattern),
				ilike(clientProfiles.lastName, pattern),
				sql`trim(coalesce(${clientProfiles.firstName}, '') || ' ' || coalesce(${clientProfiles.middleName}, '') || ' ' || coalesce(${clientProfiles.lastName}, '')) ilike ${pattern}`
			)
		: undefined

	const rows = await db
		.select({
			id: users.id,
			name: users.name,
			email: users.email,
			firstName: clientProfiles.firstName,
			middleName: clientProfiles.middleName,
			lastName: clientProfiles.lastName,
			suffix: userIdentityNames.suffix,
		})
		.from(clientProfiles)
		.innerJoin(users, eq(users.id, clientProfiles.userId))
		.leftJoin(userIdentityNames, eq(userIdentityNames.userId, users.id))
		.where(and(enpClientBase(enpUserId), search))
		.orderBy(users.name)
		.limit(input.limit)

	return rows.map(row => {
		const firstName = sanitizeSigningNamePart(row.firstName) || undefined
		const middleName = sanitizeSigningNamePart(row.middleName) || undefined
		const lastName = sanitizeSigningNamePart(row.lastName) || undefined
		const suffix = sanitizeSigningNamePart(row.suffix) || undefined
		const name = resolveEnpClientDisplayName({
			accountName: row.name,
			firstName: row.firstName,
			lastName: row.lastName,
			email: row.email,
		})
		// Only expose structured parts when they are what drove the display name
		// (same gate as resolveEnpClientDisplayName preferring scrubbed profile parts).
		const profileName = [firstName, lastName].filter(Boolean).join(" ").trim()
		const profileLegal = Boolean(firstName && lastName) && profileName === name
		return {
			id: row.id,
			name,
			email: row.email,
			...(profileLegal
				? {
						...(firstName ? { firstName } : {}),
						...(middleName ? { middleName } : {}),
						...(lastName ? { lastName } : {}),
						...(suffix ? { suffix } : {}),
					}
				: {}),
		}
	})
}

export async function enpCanUploadForClient(
	enpUserId: string,
	clientUserId: string,
	_clientEmail?: string,
	_activeContext?: EnpClientActiveContext
): Promise<boolean> {
	void _clientEmail
	void _activeContext
	const [row] = await db
		.select({ id: clientProfiles.userId })
		.from(clientProfiles)
		.innerJoin(users, eq(users.id, clientProfiles.userId))
		.where(and(eq(clientProfiles.userId, clientUserId), enpClientBase(enpUserId)))
		.limit(1)
	return Boolean(row)
}
