import { eq, sql } from "drizzle-orm"

import { globalProfiles, users } from "@repo/db/schema"

/** Anything with drizzle's `update` builder: the shared `db` or a transaction handle. */
type UpdateCapable = {
	update: (table: typeof globalProfiles) => {
		set: (values: { emailVerified: boolean; updatedAt: Date }) => {
			where: (condition: unknown) => PromiseLike<unknown>
		}
	}
}

/**
 * PAL-111: write the user's `emailVerified` onto their global profile.
 *
 * Direct drizzle writes to `users.email_verified` bypass Better Auth's `databaseHooks`, so
 * they have to mirror the flag themselves. Silent no-op when the user has no profile
 * (`users.global_profile_id` is null).
 */
export async function syncGlobalProfileEmailVerified(
	executor: unknown,
	userId: string,
	emailVerified: boolean,
	now: Date = new Date()
): Promise<void> {
	await (executor as UpdateCapable)
		.update(globalProfiles)
		.set({ emailVerified, updatedAt: now })
		.where(
			eq(
				globalProfiles.id,
				sql<string>`(select ${users.globalProfileId} from ${users} where ${users.id} = ${userId})`
			)
		)
}
