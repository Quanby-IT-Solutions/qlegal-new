import { Logger } from "@nestjs/common"
import { and, eq, isNull, sql } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

const log = new Logger("DoconchainOrgScope")

/**
 * Where DocOnChain holds the ENP's account: the Quanby parent org (`parent`) or the firm's
 * DocOnChain sub-org (`firm`). Only the matching client key can mint the ENP's JWT.
 */
export type DoconchainOrgScope = "parent" | "firm"

export function doconchainOrgScopeForCredentialSource(
	source: "parent" | "sub-org"
): DoconchainOrgScope {
	return source === "sub-org" ? "firm" : "parent"
}

/** Stored scope for the ENP behind this email, or null when unknown / not an ENP. */
export async function loadEnpDoconchainOrgScopeByEmail(
	email: string
): Promise<DoconchainOrgScope | null> {
	const normalized = email.trim().toLowerCase()
	if (!normalized) return null
	try {
		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({ scope: enpProfiles.doconchainOrgScope })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
			.limit(1)
		return row?.scope === "parent" || row?.scope === "firm" ? row.scope : null
	} catch (err) {
		log.warn(
			`DocOnChain org scope lookup failed for ${normalized}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
		return null
	}
}

/**
 * Record the scope learned from a successful mint or a completed org join/move.
 * Runs on every token use, so it is one indexed UPDATE that matches no row once the stored
 * value agrees; a non-ENP email is a no-op.
 */
export async function recordEnpDoconchainOrgScopeByEmail(
	email: string,
	scope: DoconchainOrgScope
): Promise<void> {
	const normalized = email.trim().toLowerCase()
	if (!normalized) return
	try {
		const { db } = await import("@/common/database/database.client")
		const now = new Date()
		const updated = await db
			.update(enpProfiles)
			.set({ doconchainOrgScope: scope, doconchainOrgScopeUpdatedAt: now, updatedAt: now })
			.where(
				and(
					sql`${enpProfiles.userId} = (select ${users.id} from ${users} where lower(${users.email}) = ${normalized} and ${users.deletedAt} is null limit 1)`,
					sql`${enpProfiles.doconchainOrgScope} is distinct from ${scope}`
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (updated.length) {
			log.log(`DC org scope recorded email=${normalized} scope=${scope}`)
		}
	} catch (err) {
		log.warn(
			`DocOnChain org scope update failed for ${normalized}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}
}

export async function recordEnpDoconchainOrgScopeByUserId(
	userId: string,
	scope: DoconchainOrgScope
): Promise<void> {
	const id = userId.trim()
	if (!id) return
	try {
		const { db } = await import("@/common/database/database.client")
		const now = new Date()
		const updated = await db
			.update(enpProfiles)
			.set({ doconchainOrgScope: scope, doconchainOrgScopeUpdatedAt: now, updatedAt: now })
			.where(
				and(
					eq(enpProfiles.userId, id),
					sql`${enpProfiles.doconchainOrgScope} is distinct from ${scope}`
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (updated.length) {
			log.log(`DC org scope recorded userId=${id} scope=${scope}`)
		}
	} catch (err) {
		log.warn(
			`DocOnChain org scope update failed for userId=${id}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}
}
