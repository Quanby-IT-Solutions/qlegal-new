import { eq } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

function parseBypassEmails(): Set<string> {
	const raw = env.SESSION_DEV_LIVENESS_BYPASS_EMAILS?.trim()
	if (!raw) return new Set()
	return new Set(
		raw
			.split(",")
			.map(email => email.trim().toLowerCase())
			.filter(Boolean)
	)
}

/**
 * Local/dev allowlist: named emails skip HyperVerge session liveness for every appointment.
 * No-op outside `NODE_ENV=development`.
 */
export async function isDevLivenessBypassUser(userId: string): Promise<boolean> {
	if (env.NODE_ENV !== "development") return false
	const emails = parseBypassEmails()
	if (emails.size === 0) return false

	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const email = user?.email?.trim().toLowerCase()
	return Boolean(email && emails.has(email))
}
