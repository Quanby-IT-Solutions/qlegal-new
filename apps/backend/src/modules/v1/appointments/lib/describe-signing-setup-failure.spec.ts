import { describeSigningSetupFailure } from "./describe-signing-setup-failure"

describe("describeSigningSetupFailure", () => {
	it("surfaces the database's complaint, which drizzle hides on cause", () => {
		// The shape that made a not-null violation look like a wall of SQL.
		const drizzleError = new Error(
			'Failed query: insert into "registry_acts" ("id", "enp_user_id") values (default, $1)'
		)
		drizzleError.cause = new Error(
			'null value in column "storage_expires_at" of relation "registry_acts" violates not-null constraint'
		)
		const described = describeSigningSetupFailure(drizzleError)
		expect(described).toContain("storage_expires_at")
		expect(described).toContain("violates not-null constraint")
		// The cause leads; the query is context, not the headline.
		expect(described.indexOf("storage_expires_at")).toBeLessThan(described.indexOf("Failed query"))
	})

	it("falls back to the message when there is no cause", () => {
		expect(describeSigningSetupFailure(new Error("plain failure"))).toBe("plain failure")
	})

	it("handles a string cause", () => {
		const e = new Error("wrapper")
		e.cause = "underlying detail"
		expect(describeSigningSetupFailure(e)).toContain("underlying detail")
	})

	it("ignores a blank cause rather than emitting a dangling separator", () => {
		const e = new Error("wrapper")
		e.cause = new Error("   ")
		expect(describeSigningSetupFailure(e)).toBe("wrapper")
	})

	it("handles non-Error throws", () => {
		expect(describeSigningSetupFailure("boom")).toBe("boom")
	})
})
