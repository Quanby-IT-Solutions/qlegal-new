/// <reference types="node" />
/** Read-only: what does staging actually have right now? */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import pg from "pg"

const here = import.meta.dirname
const env = readFileSync(join(here, "../../../apps/backend/.env.staging"), "utf8")
const url = env.match(/^DATABASE_URL="?([^"\n]+)"?/m)[1]

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
console.log("host:", new URL(url).hostname)

const { rows: tableRows } = await client.query(
	`select table_name from information_schema.tables where table_schema='public'`
)
const have = new Set(tableRows.map(r => r.table_name))
console.log("total public tables:", have.size)

for (const t of [
	"upload_sessions",
	"push_device_tokens",
	"consent_records",
	"data_subject_requests",
	"enp_notarial_attestation_templates",
	"file_objects",
	"users",
	"google_calendar_connections",
	"google_calendar_event_links",
	"doconchain_webhook_events",
]) {
	console.log(`  ${have.has(t) ? "ok     " : "MISSING"}  ${t}`)
}

// If upload_sessions is back, the insert could still fail on a column mismatch.
if (have.has("upload_sessions")) {
	const { rows } = await client.query(
		`select column_name, data_type, is_nullable, column_default
		 from information_schema.columns
		 where table_schema='public' and table_name='upload_sessions'
		 order by ordinal_position`
	)
	console.log("\nupload_sessions columns:")
	for (const r of rows) {
		console.log(
			`  ${r.column_name} :: ${r.data_type}` +
				` ${r.is_nullable === "NO" ? "NOT NULL" : "null-ok"}` +
				` ${r.column_default ? `default ${r.column_default}` : ""}`
		)
	}
}

const { rows: mm } = await client.query(
	`select column_name from information_schema.columns
	 where table_schema='public' and table_name='maintenance_mode'`
)
const mmCols = new Set(mm.map(r => r.column_name))
console.log("\nmaintenance_mode:")
for (const c of ["minimum_ios_version", "minimum_android_version"]) {
	console.log(`  ${mmCols.has(c) ? "ok     " : "MISSING"}  ${c}`)
}

await client.end()
