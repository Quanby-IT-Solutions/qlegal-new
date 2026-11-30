import { and, eq } from "drizzle-orm"

import { clientProfiles, enpClientDirectory, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

/** Ensure the user has a client profile so they can appear in ENP directory queries. */
export async function ensureClientProfileForDirectory(userId: string): Promise<void> {
	const [existing] = await db
		.select({ userId: clientProfiles.userId })
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	if (existing) return

	const [user] = await db
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const { firstName, lastName } = splitDisplayName(user?.name ?? "")
	await db
		.insert(clientProfiles)
		.values({
			userId,
			firstName,
			lastName,
			updatedAt: new Date(),
		})
		.onConflictDoNothing({ target: clientProfiles.userId })
}

/**
 * Add a client to an independent ENP's directory (idempotent).
 * @returns true when a new row was inserted, false when already present
 */
export async function ensureEnpClientDirectoryMembership(args: {
	enpUserId: string
	clientUserId: string
}): Promise<{ inserted: boolean }> {
	if (args.enpUserId === args.clientUserId) {
		return { inserted: false }
	}

	await ensureClientProfileForDirectory(args.clientUserId)

	const [prior] = await db
		.select({ id: enpClientDirectory.id })
		.from(enpClientDirectory)
		.where(
			and(
				eq(enpClientDirectory.enpUserId, args.enpUserId),
				eq(enpClientDirectory.clientUserId, args.clientUserId)
			)
		)
		.limit(1)

	if (prior) return { inserted: false }

	await db
		.insert(enpClientDirectory)
		.values({
			enpUserId: args.enpUserId,
			clientUserId: args.clientUserId,
		})
		.onConflictDoNothing({
			target: [enpClientDirectory.enpUserId, enpClientDirectory.clientUserId],
		})

	return { inserted: true }
}
