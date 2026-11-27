/// <reference types="node" />
import { strict as assert } from "node:assert"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

/**
 * The repair file has to keep up with the migrations.
 *
 * `drizzle-kit push` makes a database match the schema it is pointed at, deletions
 * included — so run from a branch that does not have these tables, it drops them. The
 * repair restores them additively, and is only useful while it covers everything a
 * migration creates.
 *
 * A new migration whose table is missing from the repair is a table that will not come
 * back, and the failure surfaces as something unrelated: the last one showed up as a mobile
 * upload failing with `QL20` at `0/N bytes`, because the first call writes an
 * `upload_sessions` row and there was no such table.
 */
const MIGRATIONS = join(import.meta.dirname, "../src/migrations")
const REPAIR = join(MIGRATIONS, "repair/restore-mobile-branch-tables.sql")

function tablesCreatedBy(sql: string): string[] {
	return [...sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?"([a-z_]+)"/g)].map(m => m[1]!)
}

function columnsAddedBy(sql: string): string[] {
	return [
		...sql.matchAll(/ALTER TABLE "([a-z_]+)" ADD COLUMN (?:IF NOT EXISTS )?"([a-z_]+)"/g),
	].map(m => `${m[1]}.${m[2]}`)
}

test("the repair covers every table the migrations create", () => {
	const repair = readFileSync(REPAIR, "utf8")
	const repaired = new Set(tablesCreatedBy(repair))

	const missing: string[] = []
	for (const file of readdirSync(MIGRATIONS).filter(f => f.endsWith(".sql"))) {
		const sql = readFileSync(join(MIGRATIONS, file), "utf8")
		for (const table of tablesCreatedBy(sql)) {
			if (!repaired.has(table)) missing.push(`${table} (${file})`)
		}
	}

	assert.deepEqual(
		missing,
		[],
		`these tables would not come back after a push from another branch:\n  ${missing.join(
			"\n  "
		)}\nAdd them to ${REPAIR}, guarded with IF NOT EXISTS.`
	)
})

test("the repair covers every column the migrations add", () => {
	const repair = readFileSync(REPAIR, "utf8")
	const repaired = new Set(columnsAddedBy(repair))

	const missing: string[] = []
	for (const file of readdirSync(MIGRATIONS).filter(f => f.endsWith(".sql"))) {
		const sql = readFileSync(join(MIGRATIONS, file), "utf8")
		for (const column of columnsAddedBy(sql)) {
			if (!repaired.has(column)) missing.push(`${column} (${file})`)
		}
	}

	assert.deepEqual(missing, [], `columns not covered by the repair:\n  ${missing.join("\n  ")}`)
})

/**
 * The nested migrations the mobile port adds (`<timestamp>/migration.sql`).
 *
 * The two tests above read only the flat `*.sql` files, which is where the mobile branch's
 * own migrations live. Every migration since is a folder, and most of those (the qsign
 * schema) are not the repair's to restore. These are: they are the mobile app's, so a push
 * from a branch without them drops them like the tables above.
 */
const MOBILE_NESTED_MIGRATIONS = [
	"20261128040000_review_request_idempotency_key",
	"20261128060000_review_request_idempotency_hash",
]

test("the repair covers the mobile port's nested migrations", () => {
	const repair = readFileSync(REPAIR, "utf8")
	const tables = new Set(tablesCreatedBy(repair))
	const columns = new Set(columnsAddedBy(repair))

	const missing: string[] = []
	for (const dir of MOBILE_NESTED_MIGRATIONS) {
		const sql = readFileSync(join(MIGRATIONS, dir, "migration.sql"), "utf8")
		const created = [...tablesCreatedBy(sql), ...columnsAddedBy(sql)]
		assert.ok(created.length > 0, `${dir} was read but creates nothing, so nothing is checked`)
		for (const table of tablesCreatedBy(sql)) {
			if (!tables.has(table)) missing.push(`${table} (${dir})`)
		}
		for (const column of columnsAddedBy(sql)) {
			if (!columns.has(column)) missing.push(`${column} (${dir})`)
		}
		for (const m of sql.matchAll(/CREATE UNIQUE INDEX (?:IF NOT EXISTS )?"([a-z_]+)"/g)) {
			if (!repair.includes(`"${m[1]}"`)) missing.push(`index ${m[1]} (${dir})`)
		}
	}

	assert.deepEqual(missing, [], `not covered by the repair:\n  ${missing.join("\n  ")}`)
})

test("the repair can only add — it never drops, truncates or rewrites", () => {
	// The whole reason this file is safe to hand somebody and say "run it against staging".
	// One DROP in here and it becomes the thing it exists to undo.
	const repair = readFileSync(REPAIR, "utf8")
	const statements = repair
		.split("\n")
		.filter(line => !line.trimStart().startsWith("--"))
		.join("\n")

	for (const forbidden of [/\bDROP\b/i, /\bTRUNCATE\b/i, /\bDELETE\s+FROM\b/i, /ALTER\s+COLUMN/i]) {
		assert.equal(
			forbidden.test(statements),
			false,
			`the repair contains ${forbidden} — it must only ever create what is missing`
		)
	}

	// And everything it does create is guarded, so running it twice is a no-op.
	const creates = statements.match(
		/^\s*(?:CREATE TABLE|CREATE INDEX|CREATE UNIQUE INDEX|ALTER TABLE[^\n]*ADD COLUMN)/gm
	)
	assert.ok(creates && creates.length > 0, "the repair creates nothing")
	for (const line of statements.split("\n")) {
		const isCreate = /^\s*(CREATE TABLE|CREATE INDEX|CREATE UNIQUE INDEX)/.test(line)
		const isAdd = /ADD COLUMN/.test(line)
		if (isCreate || isAdd) {
			assert.match(
				line,
				/IF NOT EXISTS/,
				`unguarded statement, so a second run would fail:\n  ${line.trim()}`
			)
		}
	}
})
