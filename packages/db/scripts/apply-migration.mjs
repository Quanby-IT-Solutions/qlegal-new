// Applies migration SQL to the database the backend actually uses.
//
//   node packages/db/scripts/apply-migration.mjs
//   node packages/db/scripts/apply-migration.mjs src/migrations/20260918120000_marketplace_offers.sql
//
// **Not `drizzle-kit push`.** `push` diffs the whole schema against the target and drops
// whatever the target has that the schema does not — which is how mobile-branch tables have
// been lost before. This applies exactly the SQL in the file and nothing else.
//
// The generalisation of `apply-pending-mobile-migrations.mjs`, which hard-coded its list:
// paths come from argv, so the next one of these does not need another script. Reads
// DATABASE_URL from apps/backend/.env — the same database the running backend uses — so
// there is no second place for the target to drift.
//
// Uses `pg`, already a dependency here, so it needs no psql install and no Docker.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import pg from "pg"

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, "../../..")

/** Default target: the delta the dev merge (196d6d56) needs and the database lacks. */
const DEFAULT_FILES = ["src/migrations/20260918120000_marketplace_offers.sql"]

// 42P07 duplicate_table, 42701 duplicate_column, 42P06 duplicate_schema, 42710 duplicate_object.
// Already applied is a skip, not a failure — re-running must be safe and boring.
const ALREADY_APPLIED = new Set(["42P07", "42701", "42P06", "42710"])

/**
 * The backend's own `.env` by default, so the target cannot drift from what the app uses.
 *
 * An explicit `DATABASE_URL` in the environment wins, which is how this gets pointed at a
 * scratch database to rehearse a migration before it touches anything real. The source is
 * printed either way — a migration applied to a surprising database is the whole hazard here.
 */
function readDatabaseUrl() {
	const fromEnv = process.env.DATABASE_URL?.trim()
	if (fromEnv) return { url: fromEnv, source: "DATABASE_URL in the environment" }

	const envPath = path.join(root, "apps/backend/.env")
	if (!fs.existsSync(envPath)) {
		throw new Error(`no ${path.relative(root, envPath)} — nothing to read DATABASE_URL from`)
	}
	const env = fs.readFileSync(envPath, "utf8")
	const line = env.match(/^DATABASE_URL\s*=\s*(.+)$/m)?.[1]?.trim()
	const url = line?.replace(/^["']|["']$/g, "")
	if (!url) throw new Error("no DATABASE_URL in apps/backend/.env")
	return { url, source: "apps/backend/.env" }
}

/** Host and database only — never the credentials — so the operator can see the target. */
function describeTarget(url) {
	try {
		const u = new URL(url)
		return `${u.hostname}${u.port ? `:${u.port}` : ""}/${u.pathname.replace(/^\/+/, "")}`
	} catch {
		return "(unparseable DATABASE_URL)"
	}
}

const files = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_FILES
const { url, source } = readDatabaseUrl()

console.log(`target: ${describeTarget(url)}  (from ${source})`)
console.log(`files : ${files.length}`)

const client = new pg.Client({ connectionString: url })
await client.connect()

let failed = 0
for (const file of files) {
	const abs = path.isAbsolute(file) ? file : path.join(root, "packages/db", file)
	if (!fs.existsSync(abs)) {
		console.log("FAIL", file, "-> no such file")
		failed += 1
		continue
	}
	const sql = fs.readFileSync(abs, "utf8")
	try {
		// The file carries its own BEGIN/COMMIT where it wants one; this wrapper makes a file
		// without them atomic too, and rolls the whole thing back on any error.
		await client.query("begin")
		await client.query(sql)
		await client.query("commit")
		console.log("OK  ", file)
	} catch (error) {
		await client.query("rollback").catch(() => {})
		if (ALREADY_APPLIED.has(error.code)) {
			console.log("SKIP", file, "-> already applied")
		} else {
			console.log("FAIL", file, "->", error.message)
			failed += 1
		}
	}
}

await client.end()
process.exit(failed > 0 ? 1 : 0)
