import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	assertDisposableDatabaseUrl,
	assertPushTargetAllowed,
	assertSeedDatabaseUrl,
	isDisposableDatabaseName,
} from "./assert-disposable-database.ts"

describe("isDisposableDatabaseName", () => {
	for (const databaseName of [
		"qlegal_load_test",
		"qlegal_e2e",
		"app_loadtest",
		"tenant_load_test",
		"tenant_test",
		"tenant_e2e",
	]) {
		it(`accepts disposable database ${databaseName}`, () => {
			assert.equal(isDisposableDatabaseName(databaseName), true)
		})
	}

	for (const databaseName of ["qlegal", "production", "qlegal_prod", "qlegal_staging"]) {
		it(`rejects production-like database ${databaseName}`, () => {
			assert.equal(isDisposableDatabaseName(databaseName), false)
		})
	}
})

describe("assertSeedDatabaseUrl", () => {
	for (const databaseName of ["q-legal-new", "turbo-template", "qlegal_local"]) {
		it(`accepts the named local development database ${databaseName}`, () => {
			assert.doesNotThrow(() =>
				assertSeedDatabaseUrl(`postgres://postgres:postgres@localhost:5432/${databaseName}`)
			)
		})
	}

	it("continues to accept disposable test databases", () => {
		assert.doesNotThrow(() =>
			assertSeedDatabaseUrl("postgres://postgres:postgres@localhost:5432/qlegal_e2e")
		)
	})

	it("rejects the development database on a remote host", () => {
		assert.throws(
			() => assertSeedDatabaseUrl("postgres://postgres:postgres@prod.example.com:5432/q-legal-new"),
			/non-local database host "prod.example.com"/
		)
	})

	it("allows a remote host when ALLOW_REMOTE_SEED is set", () => {
		assert.doesNotThrow(() =>
			assertSeedDatabaseUrl(
				"postgres://postgres:postgres@prod.example.com:5432/postgres",
				"1"
			)
		)
	})

	it("rejects other local database names", () => {
		assert.throws(
			() => assertSeedDatabaseUrl("postgres://postgres:postgres@localhost:5432/qlegal"),
			/unapproved database "qlegal"/
		)
	})
})

describe("assertDisposableDatabaseUrl", () => {
	it("accepts the local load-test database URL", () => {
		assert.doesNotThrow(() =>
			assertDisposableDatabaseUrl(
				"postgres://qlegal_load_test:qlegal_load_test@127.0.0.1:55432/qlegal_load_test"
			)
		)
	})

	it("accepts the CI disposable database URL", () => {
		assert.doesNotThrow(() =>
			assertDisposableDatabaseUrl("postgres://postgres:postgres@localhost:5432/qlegal_e2e")
		)
	})

	it("rejects missing DATABASE_URL", () => {
		assert.throws(() => assertDisposableDatabaseUrl(undefined), /DATABASE_URL is required/)
	})

	it("rejects remote database hosts", () => {
		assert.throws(
			() =>
				assertDisposableDatabaseUrl(
					"postgres://postgres:postgres@prod.example.com:5432/qlegal_e2e"
				),
			/non-local database host "prod.example.com"/
		)
	})

	it("rejects production database names on local hosts", () => {
		assert.throws(
			() => assertDisposableDatabaseUrl("postgres://postgres:postgres@localhost:5432/qlegal"),
			/non-disposable database "qlegal"/
		)
	})
})

describe("assertPushTargetAllowed", () => {
	const shared =
		"postgresql://postgres.abc:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"

	it("lets a local push through without being asked", () => {
		assert.doesNotThrow(() =>
			assertPushTargetAllowed("postgres://postgres:postgres@localhost:5432/q-legal-new", undefined)
		)
	})

	it("refuses the shared database by default", () => {
		// The whole point: `push` drops what the current branch's schema does not declare,
		// and the branch is the thing nobody checks before running it.
		assert.throws(
			() => assertPushTargetAllowed(shared, undefined),
			/Refusing to push a schema to "aws-0-ap-southeast-1\.pooler\.supabase\.com"/
		)
	})

	it("names the opt-in so the message is a way forward, not a wall", () => {
		assert.throws(() => assertPushTargetAllowed(shared, undefined), /ALLOW_REMOTE_PUSH=1/)
	})

	for (const optIn of ["1", "true", "YES"]) {
		it(`allows the shared database when asked with ${optIn}`, () => {
			assert.doesNotThrow(() => assertPushTargetAllowed(shared, optIn))
		})
	}

	for (const optIn of ["0", "false", "", " "]) {
		it(`still refuses when the opt-in says ${JSON.stringify(optIn)}`, () => {
			assert.throws(() => assertPushTargetAllowed(shared, optIn))
		})
	}

	it("requires a database url at all", () => {
		assert.throws(() => assertPushTargetAllowed(undefined, "1"), /DATABASE_URL is required/)
		assert.throws(() => assertPushTargetAllowed("not-a-url", "1"), /must be a valid URL/)
	})
})
