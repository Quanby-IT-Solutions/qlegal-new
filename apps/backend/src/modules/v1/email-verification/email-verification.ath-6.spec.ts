import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ATH-6 email verification grandfathering", () => {
	const migration = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/db/src/migrations/20260814200000_email_verified_default_false/migration.sql"
		),
		"utf8"
	)

	it("changes only the column default and does not flip existing rows", () => {
		expect(migration).toMatch(/ALTER TABLE "users" ALTER COLUMN "email_verified" SET DEFAULT false/)
		expect(migration).not.toMatch(/UPDATE\s+"users"/i)
	})
})
