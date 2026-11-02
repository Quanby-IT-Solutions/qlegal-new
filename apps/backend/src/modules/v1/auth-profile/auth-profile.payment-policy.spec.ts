import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ENP payment cancellation policy storage", () => {
	const service = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
	const migration = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/db/src/migrations/20261028160000_enp_payment_cancellation_policy/migration.sql"
		),
		"utf8"
	)

	it("stores a blank policy as null and returns it on each profile read", () => {
		expect(service).toContain(
			"enpPatch.paymentCancellationPolicy = data.paymentCancellationPolicy.trim() || null"
		)
		expect(service).toContain("paymentCancellationPolicy: enpRow.paymentCancellationPolicy ?? null")
		expect(service).toContain(
			"paymentCancellationPolicy: enpRow?.paymentCancellationPolicy ?? null"
		)
		expect(service).toContain("paymentCancellationPolicy: null")
	})

	it("adds a nullable text column idempotently", () => {
		expect(migration).toContain('ADD COLUMN IF NOT EXISTS "payment_cancellation_policy" text')
		expect(migration).not.toContain("NOT NULL")
	})
})
