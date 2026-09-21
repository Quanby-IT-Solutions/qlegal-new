// One-off: apply the five migrations committed on 27–28 Aug that were never run against
// the dev database. Each runs in its own transaction; all five are additive, and one
// already applied is reported as a skip rather than a failure.
//
//   node packages/db/scripts/apply-pending-mobile-migrations.mjs
//
// Reads DATABASE_URL from apps/backend/.env — the same database the running backend uses.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import pg from "pg"

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, "../../..")

const env = fs.readFileSync(path.join(root, "apps/backend/.env"), "utf8")
const url = env.match(/^DATABASE_URL="([^"]+)"/m)?.[1]
if (!url) throw new Error("no DATABASE_URL in apps/backend/.env")

const files = [
	"src/migrations/20260827140000_registry_storage_expires_at/migration.sql",
	"src/migrations/20260828100000_push_device_tokens.sql",
	"src/migrations/20260828110000_privacy_consent_and_requests.sql",
	"src/migrations/20260828120000_minimum_app_version.sql",
	"src/migrations/20260828130000_resumable_uploads.sql",
]

// 42P07 duplicate_table, 42701 duplicate_column: this migration is already in.
const ALREADY_APPLIED = new Set(["42P07", "42701"])

const client = new pg.Client({ connectionString: url })
await client.connect()
for (const file of files) {
	const sql = fs.readFileSync(path.join(root, "packages/db", file), "utf8")
	try {
		await client.query("begin")
		await client.query(sql)
		await client.query("commit")
		console.log("OK  ", file)
	} catch (error) {
		await client.query("rollback")
		const label = ALREADY_APPLIED.has(error.code) ? "SKIP" : "FAIL"
		console.log(label, file, "->", error.message)
	}
}
await client.end()
