import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { buildTenantScopedHardeningSql } from "./merge-notario-stage.ts"

describe("buildTenantScopedHardeningSql", () => {
	const sql = buildTenantScopedHardeningSql().join("\n")

	it("replaces global identity uniqueness with tenant-scoped uniqueness", () => {
		assert.match(sql, /DROP CONSTRAINT IF EXISTS "users_email_key"/)
		assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS "users_platform_email_uidx"/)
		assert.match(sql, /lower\("email"\)/)
		assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS "enp_profiles_platform_certificate_id_uidx"/)
		assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS "dm_conversations_platform_conv_key_uidx"/)
		assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS "hyperverge_transactions_platform_hv_transaction_uidx"/)
	})

	it("keeps the statements additive apart from targeted constraint swaps", () => {
		assert.doesNotMatch(sql, /^\s*TRUNCATE\b/im)
		assert.doesNotMatch(sql, /^\s*DELETE\b/im)
		assert.doesNotMatch(sql, /DROP\s+TABLE/i)
		assert.doesNotMatch(sql, /DROP\s+SCHEMA/i)
	})
})
