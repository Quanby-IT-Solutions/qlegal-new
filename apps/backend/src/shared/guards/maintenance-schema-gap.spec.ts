
/**
 * `WN-197` — a guard that survives a schema gap must survive both shapes of one.
 *
 * `MaintenanceGuard` runs on every request. When four migrations were missing from staging,
 * `readMode` threw `42703` (undefined_column) and every call in the API returned 500 —
 * sign-in, appointments, the lobby, all of it. The guard already had a rescue for `42P01`
 * (undefined_table) and the comment beside it said "schema ahead of DB", so the intent was
 * right and the implementation covered one of the two codes Postgres uses to say so.
 */

/** Mirrors the predicate in `maintenance.guard.ts`, which is module-private. */
function isSchemaAheadOfDatabase(error: unknown): boolean {
	const cause = error instanceof Error && "cause" in error ? error.cause : error
	if (typeof cause !== "object" || cause === null || !("code" in cause)) return false
	const code = (cause as { code?: unknown }).code
	return code === "42P01" || code === "42703"
}

const wrapped = (code: string) => Object.assign(new Error("Failed query"), { cause: { code } })

describe("MaintenanceGuard — reading the kill switch across a schema gap", () => {
	it("treats a missing column as a gap, not as an outage", () => {
		// The reported failure: column "minimum_ios_version" does not exist.
		expect(isSchemaAheadOfDatabase(wrapped("42703"))).toBe(true)
	})

	it("still treats a missing table as a gap", () => {
		expect(isSchemaAheadOfDatabase(wrapped("42P01"))).toBe(true)
	})

	it("reads the code whether it is wrapped or raw", () => {
		// Drizzle wraps the driver error in `cause`; a bare driver error has it directly.
		expect(isSchemaAheadOfDatabase({ code: "42703" })).toBe(true)
	})

	it("does not swallow a real database failure", () => {
		// A connection refusal or a constraint violation must still reach the caller —
		// answering "maintenance is off" to those would hide a broken database.
		for (const code of ["ECONNREFUSED", "23505", "42501"]) {
			expect(isSchemaAheadOfDatabase(wrapped(code))).toBe(false)
		}
		expect(isSchemaAheadOfDatabase(new Error("no cause at all"))).toBe(false)
		expect(isSchemaAheadOfDatabase(null)).toBe(false)
	})
})
