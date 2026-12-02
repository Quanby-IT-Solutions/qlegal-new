/** True when `error` (or any `cause` in its chain) is a Postgres error with this SQLSTATE. */
export function hasPgCode(error: unknown, code: string): boolean {
	const seen = new Set<unknown>()
	let current: unknown = error
	while (current && typeof current === "object" && !seen.has(current)) {
		seen.add(current)
		if ("code" in current && (current as { code?: string }).code === code) return true
		current = "cause" in current ? (current as { cause?: unknown }).cause : undefined
	}
	return false
}

/** unique_violation (23505), e.g. two concurrent inserts racing a partial unique index. */
export function isUniqueViolation(error: unknown): boolean {
	return hasPgCode(error, "23505")
}
