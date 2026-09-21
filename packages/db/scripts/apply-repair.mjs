// Apply the additive repair that restores the tables a `drizzle-kit push` from another
// branch dropped.
//
//   node packages/db/scripts/apply-repair.mjs          # apps/backend/.env
//   node packages/db/scripts/apply-repair.mjs .env.staging
//
// The repair file itself is the source of truth; this only reads DATABASE_URL, refuses to
// run anything destructive, and prints the readout. `psql` is not installed on every
// machine here, which is the only reason it exists.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, "../../..")

const envFile = process.argv[2] ?? ".env"
const envPath = path.join(root, "apps/backend", envFile)
const url = fs.readFileSync(envPath, "utf8").match(/^DATABASE_URL="([^"]+)"/m)?.[1]
if (!url) throw new Error(`no DATABASE_URL in ${envPath}`)

const repairPath = path.join(
	root,
	"packages/db/src/migrations/repair/restore-mobile-branch-tables.sql"
)
const sql = fs.readFileSync(repairPath, "utf8")

// The same invariant `repair-covers-migrations.test.ts` enforces, re-checked against the
// bytes actually about to be sent. A repair that can drop is not a repair.
const body = sql
	.split("\n")
	.filter(line => !line.trimStart().startsWith("--"))
	.join("\n")
for (const forbidden of [/\bDROP\b/i, /\bTRUNCATE\b/i, /\bDELETE\s+FROM\b/i, /ALTER\s+COLUMN/i]) {
	if (forbidden.test(body)) {
		throw new Error(`refusing to run: the repair contains ${forbidden} and must only ever add`)
	}
}

console.log(`target : ${new URL(url).host}`)
console.log(`repair : ${path.relative(root, repairPath)}`)

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
	const result = await client.query(sql)
	// The file ends in a SELECT readout; every column should say `present`.
	const readout = (Array.isArray(result) ? result : [result]).filter(r => r?.rows?.length).pop()
	if (readout) {
		for (const [name, state] of Object.entries(readout.rows[0])) {
			console.log(`${state === "present" ? "  ok  " : " MISS "} ${name}: ${state}`)
		}
	}
	console.log("repair applied")
} finally {
	await client.end()
}
