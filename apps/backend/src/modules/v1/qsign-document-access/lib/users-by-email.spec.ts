import { PgDialect } from "drizzle-orm/pg-core"

import { emailKey, usersByLowerEmail } from "./users-by-email"

describe("users by lower email", () => {
	it("matches a mixed-case address on lower(users.email)", () => {
		expect(emailKey("Ada@Example.com")).toBe(emailKey("ada@example.com"))
		const query = new PgDialect().sqlToQuery(
			usersByLowerEmail(["Ada@Example.com", "ADA@example.com"])
		)
		expect(query.sql.toLowerCase()).toContain("lower(")
		expect(query.params).toEqual(["ada@example.com"])
	})
})
