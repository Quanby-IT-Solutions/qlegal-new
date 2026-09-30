/// <reference types="node" />
/**
 * Apply `migrations/repair/restore-mobile-branch-tables.sql` to whatever
 * `apps/backend/.env.staging` points at, then verify the result.
 *
 * Exists because `psql` is not installed on every machine here, and the repair is otherwise
 * a copy-paste into the Supabase SQL editor. The repair itself is additive-only; this script
 * re-checks that before sending it, so it cannot become a delivery mechanism for a file that
 * someone later edited.
 *
 *   node scripts/apply-mobile-table-repair.mjs            # apply
 *   DRY_RUN=1 node scripts/apply-mobile-table-repair.mjs  # check the file, connect to nothing
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

const here = import.meta.dirname
const REPAIR = join(here, "../src/migrations/repair/restore-mobile-branch-tables.sql")
const ENV = join(here, "../../../apps/backend/.env.staging")

const sql = readFileSync(REPAIR, "utf8")

// The repair is only safe to run unattended because it never removes anything. Verify that
// against the file on disk rather than trusting its reputation.
const statements = sql
	.split("\n")
	.filter(line => !line.trimStart().startsWith("--"))
	.join("\n")
for (const forbidden of [/\bDROP\b/i, /\bTRUNCATE\b/i, /\bDELETE\s+FROM\b/i, /ALTER\s+COLUMN/i]) {
	if (forbidden.test(statements)) {
		console.error(`Refusing to run: the repair file now contains ${forbidden}.`)
		process.exit(1)
	}
}

const TABLES = [
	"upload_sessions",
	"push_device_tokens",
	"consent_records",
	"data_subject_requests",
	"enp_notarial_attestation_templates",
]
const COLUMNS = ["minimum_ios_version", "minimum_android_version"]

const env = readFileSync(ENV, "utf8")
const match = env.match(/^DATABASE_URL="?([^"\n]+)"?/m)
if (!match) {
	console.error(`No DATABASE_URL in ${ENV}`)
	process.exit(1)
}
const host = new URL(match[1]).hostname

if (process.env["DRY_RUN"]) {
	console.log(`repair file OK — additive only, ${sql.length} bytes`)
	console.log(`would apply to host: ${host}`)
	process.exit(0)
}

const { default: pg } = await import("pg")
const client = new pg.Client({
	connectionString: match[1],
	ssl: { rejectUnauthorized: false },
})
await client.connect()
console.log(`connected to ${host}`)

const result = await client.query(sql)
const last = Array.isArray(result) ? result[result.length - 1] : result
console.log("repair reported:", last.rows?.[0] ?? "(applied)")

// Re-read the catalog rather than trusting the repair's own closing SELECT.
const { rows: tableRows } = await client.query(
	`select table_name from information_schema.tables where table_schema = 'public'`
)
const have = new Set(tableRows.map(r => r.table_name))
const { rows: columnRows } = await client.query(
	`select column_name from information_schema.columns
	 where table_schema = 'public' and table_name = 'maintenance_mode'`
)
const haveColumn = new Set(columnRows.map(r => r.column_name))

let ok = true
console.log("\nverification:")
for (const table of TABLES) {
	const present = have.has(table)
	ok &&= present
	console.log(`  ${present ? "ok " : "MISSING"}  ${table}`)
}
for (const column of COLUMNS) {
	const present = haveColumn.has(column)
	ok &&= present
	console.log(`  ${present ? "ok " : "MISSING"}  maintenance_mode.${column}`)
}

await client.end()
if (!ok) {
	console.error("\nSomething is still missing — do not call this fixed.")
	process.exit(1)
}
console.log("\nAll present. Mobile document upload should work now.")
