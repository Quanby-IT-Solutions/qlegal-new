/// <reference types="node" />
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { after, before, describe, it } from "node:test"
import { Pool } from "pg"

import { assertDisposableDatabaseUrl } from "./assert-disposable-database.ts"

/**
 * T-014 M4: `sub_orgs_prevent_cycle` blocks cycles and trees deeper than 3 levels.
 * Runs only against a disposable local DB that already has the schema:
 *   T014_TRIGGER_DATABASE_URL=postgres://postgres:@localhost:5432/qlegal_t014_test \
 *     node --import tsx --test scripts/t014-enterprise-tree-trigger.test.ts
 */
const url = process.env.T014_TRIGGER_DATABASE_URL
const MIGRATION = join(
	import.meta.dirname,
	"../src/migrations/20261125140300_sub_orgs_prevent_cycle/migration.sql"
)

describe(
	"sub_orgs_prevent_cycle trigger",
	{ skip: !url && "T014_TRIGGER_DATABASE_URL not set" },
	() => {
		let pool: Pool
		const owner = "t014-trigger-owner"
		const ids = ["t14a", "t14b", "t14c", "t14d", "t14e"]

		before(async () => {
			assertDisposableDatabaseUrl(url)
			pool = new Pool({ connectionString: url })
			for (const stmt of readFileSync(MIGRATION, "utf8").split("--> statement-breakpoint")) {
				await pool.query(stmt)
			}
			await pool.query(
				`insert into users (id, name, email) values ($1, 'Owner', 'owner@t014.test') on conflict do nothing`,
				[owner]
			)
			for (const id of ids.slice(0, 4)) {
				await pool.query(
					`insert into sub_orgs (id, owner_id, name, kind, path) values ($1, $2, $1, 'firm', '/' || $1)`,
					[id, owner]
				)
			}
			await pool.query(
				`update sub_orgs set parent_id = 't14a', path = '/t14a/t14b' where id = 't14b'`
			)
			await pool.query(
				`update sub_orgs set parent_id = 't14b', path = '/t14a/t14b/t14c' where id = 't14c'`
			)
		})

		after(async () => {
			if (!pool) return
			await pool.query(`update sub_orgs set parent_id = null where id = any($1)`, [ids])
			await pool.query(`delete from sub_orgs where id = any($1)`, [ids])
			await pool.query(`delete from users where id = $1`, [owner])
			await pool.end()
		})

		it("refuses moving a node under its own descendant", async () => {
			await assert.rejects(
				pool.query(`update sub_orgs set parent_id = 't14c' where id = 't14a'`),
				/own subtree/
			)
		})

		it("refuses a self parent", async () => {
			await assert.rejects(
				pool.query(`update sub_orgs set parent_id = 't14d' where id = 't14d'`),
				/own parent/
			)
		})

		it("refuses a 4th level on update and on insert", async () => {
			await assert.rejects(
				pool.query(`update sub_orgs set parent_id = 't14c' where id = 't14d'`),
				/3 levels/
			)
			await assert.rejects(
				pool.query(
					`insert into sub_orgs (id, owner_id, name, kind, parent_id, path) values ('t14e', $1, 'e', 'firm', 't14c', '/t14a/t14b/t14c/t14e')`,
					[owner]
				),
				/3 levels/
			)
		})

		it("counts the moved subtree's depth", async () => {
			await pool.query(
				`update sub_orgs set parent_id = 't14a', path = '/t14a/t14d' where id = 't14d'`
			)
			// t14b has a child, so under t14d it would reach level 4.
			await assert.rejects(
				pool.query(`update sub_orgs set parent_id = 't14d' where id = 't14b'`),
				/3 levels/
			)
		})
	}
)
