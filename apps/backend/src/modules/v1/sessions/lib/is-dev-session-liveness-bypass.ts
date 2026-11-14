import { eq } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

/**
 * Treat session / daily liveness as already passed for lobby UI, presence gate,
 * and join checks — every appointment, without inserting DB rows.
 *
 * Local-only: enabled when NODE_ENV=development and either:
 * - SESSION_DEV_RELAX_IDENTITY=true (all users), or
 * - the user's email is listed in SESSION_DEV_LIVENESS_BYPASS_EMAILS
 *
 * `users.kyc_bypass` does **not** skip liveness (eKYC only).
 */
export async function isDevSessionLivenessBypass(userId: string): Promise<boolean> {
	if (env.NODE_ENV !== "development") return false
	if (env.SESSION_DEV_RELAX_IDENTITY === "true") return true

	const raw = env.SESSION_DEV_LIVENESS_BYPASS_EMAILS?.trim()
	if (!raw) return false

	const emails = raw
		.split(",")
		.map(e => e.trim().toLowerCase())
		.filter(Boolean)
	if (emails.length === 0) return false

	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)

	const email = user?.email?.trim().toLowerCase()
	return Boolean(email && emails.includes(email))
}
