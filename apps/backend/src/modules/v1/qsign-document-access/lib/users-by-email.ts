import { sql } from "drizzle-orm"

import { users } from "@repo/db/schema"

/** Compare account emails without caring about the case they were stored in. */
export function emailKey(email: string | null | undefined): string {
	return email?.trim().toLowerCase() ?? ""
}

/**
 * `lower(users.email) in (...)`.
 *
 * The stored address and the address on the ceremony can differ only by case.
 * An exact `inArray(users.email, ...)` misses `Ada@Example.com` when the row
 * holds `ada@example.com`.
 */
export function usersByLowerEmail(emails: readonly string[]) {
	const lowered = [...new Set(emails.map(email => emailKey(email)).filter(Boolean))]
	if (lowered.length === 0) return sql`false`
	return sql`lower(${users.email}) in (${sql.join(
		lowered.map(email => sql`${email}`),
		sql`, `
	)})`
}
