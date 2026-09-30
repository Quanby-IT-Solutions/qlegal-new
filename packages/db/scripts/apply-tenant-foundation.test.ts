import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	buildTenantFoundationSql,
	resolveTenantPlatformSeed,
	TENANT_PLATFORM_TABLES,
} from "./apply-tenant-foundation.ts"

describe("resolveTenantPlatformSeed", () => {
	it("accepts known tenant platform ids", () => {
		assert.equal(resolveTenantPlatformSeed("qlegal").id, "qlegal")
		assert.equal(resolveTenantPlatformSeed("notarioph").id, "notarioph")
	})

	it("rejects unknown tenant platform ids", () => {
		assert.throws(
			() => resolveTenantPlatformSeed("source"),
			/TENANT_PLATFORM_ID must be one of: qlegal, notarioph/
		)
	})
})

describe("buildTenantFoundationSql", () => {
	const sql = buildTenantFoundationSql().join("\n")

	it("only targets the schema foundation tenant tables", () => {
		for (const table of TENANT_PLATFORM_TABLES) {
			assert.match(sql, new RegExp(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "platform_id"`))
			assert.match(sql, new RegExp(`UPDATE "${table}" SET "platform_id" = \\$1`))
		}

		assert.doesNotMatch(sql, /ALTER TABLE "appointments" ADD COLUMN/)
	})

	it("uses additive and idempotent DDL", () => {
		assert.match(sql, /CREATE TABLE IF NOT EXISTS "platforms"/)
		assert.match(sql, /CREATE INDEX IF NOT EXISTS "platforms_status_idx"/)
		assert.match(sql, /CREATE INDEX IF NOT EXISTS "users_platform_id_idx"/)
		assert.match(sql, /EXCEPTION WHEN duplicate_object THEN/)
	})

	it("does not contain destructive operations", () => {
		assert.doesNotMatch(sql, /^\s*DROP\b/im)
		assert.doesNotMatch(sql, /^\s*TRUNCATE\b/im)
		assert.doesNotMatch(sql, /^\s*DELETE\b/im)
		assert.doesNotMatch(sql, /\bALTER\s+COLUMN\b/i)
	})
})
