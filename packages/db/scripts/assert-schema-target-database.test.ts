import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	assertSchemaTargetDatabaseUrl,
	parseDatabaseTarget,
} from "./assert-schema-target-database.ts"

describe("parseDatabaseTarget", () => {
	it("reads the database host, username, and database name from DATABASE_URL", () => {
		assert.deepEqual(
			parseDatabaseTarget(
				"postgresql://postgres:secret@db.qcpfowrnesusclxbngay.supabase.co:5432/postgres"
			),
			{
				database: "postgres",
				host: "db.qcpfowrnesusclxbngay.supabase.co",
				username: "postgres",
			}
			)
	})
})

describe("assertSchemaTargetDatabaseUrl", () => {
	const targetUrl =
		"postgresql://postgres:secret@db.qcpfowrnesusclxbngay.supabase.co:5432/postgres"

	it("accepts the explicit clone target host when schema mutation is allowed", () => {
		assert.doesNotThrow(() =>
			assertSchemaTargetDatabaseUrl({
				allowSchemaMutation: "true",
				databaseUrl: targetUrl,
				expectedDatabaseHost: "db.qcpfowrnesusclxbngay.supabase.co",
			})
		)
	})

	it("rejects remote schema mutation without the explicit allow flag", () => {
		assert.throws(
			() =>
				assertSchemaTargetDatabaseUrl({
					databaseUrl: targetUrl,
					expectedDatabaseHost: "db.qcpfowrnesusclxbngay.supabase.co",
				}),
			/ALLOW_REMOTE_SCHEMA_MUTATION=true is required/
		)
	})

	it("rejects the original source pooler host even when mutation is allowed", () => {
		assert.throws(
			() =>
				assertSchemaTargetDatabaseUrl({
					allowSchemaMutation: "true",
					databaseUrl:
						"postgresql://postgres.hrlnkwdiqaezafokvxvv:secret@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres",
					expectedDatabaseHost: "db.qcpfowrnesusclxbngay.supabase.co",
				}),
			/expected host "db\.qcpfowrnesusclxbngay\.supabase\.co" but received "aws-1-ap-southeast-1\.pooler\.supabase\.com"/
		)
	})

	it("rejects missing expected target host configuration", () => {
		assert.throws(
			() =>
				assertSchemaTargetDatabaseUrl({
					allowSchemaMutation: "true",
					databaseUrl: targetUrl,
				}),
			/EXPECTED_DATABASE_HOST is required/
		)
	})
})
