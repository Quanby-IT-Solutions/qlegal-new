import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	assertDisposableDatabaseUrl,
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
	for (const databaseName of ["q-legal-new", "q_illegal_new", "turbo-template"]) {
		it(`accepts the named local development database ${databaseName}`, () => {
			assert.doesNotThrow(() =>
				assertSeedDatabaseUrl(
					`postgres://postgres:postgres@localhost:5432/${databaseName}`
				)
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
			() =>
				assertSeedDatabaseUrl(
					"postgres://postgres:postgres@prod.example.com:5432/q-legal-new"
				),
			/non-local database host "prod.example.com"/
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
