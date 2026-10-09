/**
 * Flatten an error into something an operator can act on.
 *
 * Drizzle wraps a failed statement as `Failed query: <sql> params: <...>` and puts
 * the database's actual complaint on `cause`. Logging only `message` therefore
 * prints a wall of SQL that says nothing about what went wrong — a real
 * `not-null constraint` violation was diagnosed only by reproducing the insert
 * by hand. The cause is what matters, so surface it first.
 */
export function describeSigningSetupFailure(error: unknown): string {
	if (!(error instanceof Error)) return String(error)

	const cause = error.cause
	const causeMessage =
		cause instanceof Error ? cause.message : typeof cause === "string" ? cause : null

	if (!causeMessage?.trim()) return error.message

	// The cause is the useful half; keep a short tail of the wrapper for context.
	return `${causeMessage.trim()} — while running: ${error.message.slice(0, 160)}`
}
