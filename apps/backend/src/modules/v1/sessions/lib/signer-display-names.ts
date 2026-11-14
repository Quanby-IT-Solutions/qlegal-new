import { inArray } from "drizzle-orm"

import { clientProfiles, enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Display name per user id, as the signer roster shows it: client profile, then ENP profile with
 * prefix and suffix, then the account name. Every id gets an entry.
 *
 * Pass the open signing transaction as `executor` from inside one: a pool read there takes a second
 * connection per request and starves a small pool (QUA-627).
 */
export async function loadSignerDisplayNames(
	userIds: string[],
	executor: Pick<typeof db, "select"> = db
): Promise<Map<string, string>> {
	const map = new Map<string, string>()
	if (!userIds.length) return map

	const [cRows, eRows, uRows] = await Promise.all([
		executor
			.select({
				userId: clientProfiles.userId,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
			})
			.from(clientProfiles)
			.where(inArray(clientProfiles.userId, userIds)),
		executor
			.select({
				userId: enpProfiles.userId,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(enpProfiles)
			.where(inArray(enpProfiles.userId, userIds)),
		executor
			.select({ id: users.id, name: users.name })
			.from(users)
			.where(inArray(users.id, userIds)),
	])

	for (const c of cRows) {
		map.set(c.userId, `${c.firstName} ${c.lastName}`.trim())
	}
	for (const e of eRows) {
		const parts = [e.prefix, e.firstName, e.lastName, e.suffix].filter(Boolean)
		map.set(e.userId, parts.join(" ").trim() || "ENP")
	}
	for (const u of uRows) {
		if (!map.has(u.id) && u.name) map.set(u.id, u.name)
	}
	for (const id of userIds) {
		if (!map.has(id)) map.set(id, "User")
	}
	return map
}
