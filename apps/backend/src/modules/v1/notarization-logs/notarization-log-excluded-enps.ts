import { sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

/**
 * Internal/test ENP accounts that must never appear in notarization-log counts or
 * Qredit KPIs. They can still run notarization sessions; only platform analytics
 * omit them.
 *
 * Match on the stable mailbox (ignore Better Auth `.removed.<timestamp>` suffixes).
 */
export const NOTARIZATION_LOG_EXCLUDED_EMAILS = [
	"chanomontesor@gmail.com",
	"genervencentdelute@gmail.com",
	"lxlmiraculum@gmail.com",
	"iceiceicebell@gmail.com",
	"vegaclarence88@gmail.com",
	"vegaclarence77@gmail.com",
	"hatdog09@yopmail.com",
	"vegaclarenceme@yopmail.com",
	"vega.clarence.09@gmail.com",
] as const

const EXCLUDED_EMAIL_SET = new Set(
	NOTARIZATION_LOG_EXCLUDED_EMAILS.map(email => email.toLowerCase())
)

/** Strip soft-delete mailbox suffixes so removed accounts still match. */
export function normalizeNotarizationLogEmail(email: string): string {
	return email
		.trim()
		.toLowerCase()
		.replace(/\.removed\.\d+$/i, "")
}

export function isExcludedFromNotarizationLogs(email: string | null | undefined): boolean {
	if (!email) return false
	return EXCLUDED_EMAIL_SET.has(normalizeNotarizationLogEmail(email))
}

/**
 * SQL predicate: this users.email column is not on the notarization-log denylist.
 * Requires the query to join `users` (or an alias with an email column).
 */
export function notarizationLogEmailNotExcluded(emailColumn: AnyPgColumn): SQL {
	const normalized = sql`regexp_replace(lower(${emailColumn}), '\\.removed\\.\\d+$', '')`
	return sql`${normalized} not in (${sql.join(
		NOTARIZATION_LOG_EXCLUDED_EMAILS.map(email => sql`${email}`),
		sql`, `
	)})`
}
