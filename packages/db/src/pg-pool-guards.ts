import type { Pool } from "pg"

/**
 * node-postgres drops an idle client that errors, then emits `error` on the Pool.
 * With no listener, Node treats that as an uncaught exception and exits (this is
 * the 57P01 / Supavisor "administrator command" crash).
 *
 * A checked-out client is different: the pool removes its idle listener while the
 * client is in use, and drizzle transactions call `pool.connect()` then `client.query()`.
 * An error on that client (the ErrorResponse, or the socket `end` that follows it)
 * is emitted on the client itself. `pool.query()` listens; a bare checked-out client
 * does not, so the same disconnect kills the process mid-transaction.
 *
 * Listening on the pool and on each new client keeps the process up. pg already
 * discards the socket: `_remove` for idle errors, and `release` when the caller
 * passes an error or the client is no longer queryable.
 *
 * Log only the code and message. The pool assigns `err.client` before it re-emits,
 * and that client holds the connection string.
 */
const reportedErrors = new WeakSet<object>()
const guardedPools = new WeakSet<Pool>()

function readCode(err: Error): string {
	if ("code" in err && typeof err.code === "string" && err.code.length > 0) return err.code
	return "unknown"
}

function redactConnectionStrings(text: string): string {
	return text.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-connection-string]")
}

function reportDatabasePoolError(err: Error): void {
	if (reportedErrors.has(err)) return
	reportedErrors.add(err)
	const message = redactConnectionStrings(err.message || "database connection error")
	// Framework-agnostic package: Nest's Logger is not available here, and stdout
	// is what the backend process ships to CloudWatch. Warn, because a pooler
	// restart is expected and the process keeps serving.
	// eslint-disable-next-line no-console
	console.warn(`Database pool dropped a broken connection (${readCode(err)}): ${message}`)
}

export function attachDatabasePoolGuards(pool: Pool): void {
	if (guardedPools.has(pool)) return
	guardedPools.add(pool)

	pool.on("error", reportDatabasePoolError)
	pool.on("connect", client => {
		client.on("error", reportDatabasePoolError)
	})
}
