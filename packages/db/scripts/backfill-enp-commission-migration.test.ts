/// <reference types="node" />
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { after, before, describe, it } from "node:test"
import { Client } from "pg"

import { assertSeedDatabaseUrl } from "./assert-disposable-database.ts"

/**
 * Runs the real backfill migration file against seeded rows on the LOCAL database.
 *
 * Gated: it only runs with `RUN_DB_MIGRATION_TESTS=1` (and DATABASE_URL pointing at a local,
 * approved database, see assert-disposable-database.ts); otherwise every test is skipped. Nothing
 * outlives it: it works in a scratch schema inside one transaction that is always rolled back,
 * and `search_path` is that schema only, so the public tables can not be reached.
 *
 *   RUN_DB_MIGRATION_TESTS=1 DATABASE_URL=postgres://postgres:@localhost:5432/q-legal-new \
 *     pnpm --filter @repo/db test:backfill-migration
 */
const MIGRATION = join(
	import.meta.dirname,
	"../src/migrations/20261116230000_backfill_legacy_enp_commission_certificate_approved/migration.sql"
)
const SCHEMA = "t_enp_backfill_scratch"
const BACKUP = "enp_commission_backfill_20261116_backup"
const enabled = process.env.RUN_DB_MIGRATION_TESTS === "1"

/**
 * What the discriminator does to a course-certified lawyer with self-entered roll, NPN and a future
 * date. The rule is the admin Users & Roles one (platform_role 'none' + approved), so: not backfilled.
 */
const LAWYER_WITH_ENP_CREDENTIALS_IS_BACKFILLED = false

const PAST = "2020-01-01 00:00:00"
const FUTURE = "2099-01-01 00:00:00"
const OLD_UPDATED_AT = "2025-05-05 05:05:05"

type Seed = {
	id: string
	certificate?: string
	commission?: string
	roll?: string | null
	npn?: string | null
	validUntil?: string | null
	sc?: string | null
	lawyerVerification?: string
	platformRole?: string
}

const enp = (id: string, extra: Partial<Seed> = {}): Seed => ({
	id,
	certificate: "certified",
	commission: "none",
	roll: "ROLL-1",
	npn: "NPN-1",
	validUntil: FUTURE,
	sc: "active",
	...extra,
})

const SEEDS: Seed[] = [
	enp("legacy_enp"),
	enp("lawyer", { lawyerVerification: "approved", sc: null }),
	enp("expired", { validUntil: PAST }),
	enp("pending", { commission: "pending" }),
	enp("rejected", { commission: "rejected" }),
	enp("sc_blocked", { sc: "revoked" }),
	enp("sc_null", { sc: null }),
	enp("not_certified", { certificate: "none" }),
	enp("blank_npn", { npn: "  " }),
	enp("no_valid_until", { validUntil: null }),
	// What the admin page calls ENP: already approved, so never a 'none' candidate.
	enp("admin_enp", { commission: "approved" }),
	enp("staff_none", { platformRole: "admin" }),
	enp("staff_approved", { commission: "approved", platformRole: "admin" }),
]

/**
 * Rows the clause backfills: none. The admin rule needs 'approved' and the backfill only reads
 * 'none', so even a legacy ENP with every credential stays a lawyer (as the admin page shows it).
 */
const EXPECT_BACKFILLED = new Set<string>(
	LAWYER_WITH_ENP_CREDENTIALS_IS_BACKFILLED ? ["lawyer"] : []
)

/** The revert statement, taken verbatim from the migration's header comment. */
function revertFromHeader(sql: string): string {
	const lines = sql.split("\n")
	const start = lines.findIndex(line => line.includes("-- REVERT"))
	const body: string[] = []
	for (const line of lines.slice(start + 1)) {
		if (!line.startsWith("--   ")) {
			if (body.length > 0) break
			continue
		}
		body.push(line.replace(/^--\s{3}/, ""))
	}
	return body.join("\n")
}

describe(
	"backfill_legacy_enp_commission_certificate_approved migration",
	{ skip: !enabled },
	() => {
		const sql = readFileSync(MIGRATION, "utf8")
		let client: Client

		const statuses = async () => {
			const { rows } = await client.query<{
				user_id: string
				commission_certificate_status: string
				updated_at: string
			}>(
				`SELECT user_id, commission_certificate_status, updated_at::text FROM enp_profiles ORDER BY user_id`
			)
			return new Map(rows.map(row => [row.user_id, row]))
		}
		const backup = async () => {
			const { rows } = await client.query<{
				user_id: string
				previous_commission_certificate_status: string
				previous_updated_at: string
				backed_up_at: Date
			}>(
				`SELECT user_id, previous_commission_certificate_status, previous_updated_at::text, backed_up_at FROM ${BACKUP} ORDER BY user_id`
			)
			return rows
		}

		before(async () => {
			assertSeedDatabaseUrl(process.env.DATABASE_URL)
			client = new Client({ connectionString: process.env.DATABASE_URL })
			await client.connect()
			await client.query("BEGIN")
			await client.query(`CREATE SCHEMA ${SCHEMA}`)
			await client.query(`SET LOCAL search_path = ${SCHEMA}`)
			await client.query(`CREATE TABLE enp_profiles (LIKE public.enp_profiles INCLUDING DEFAULTS)`)
			await client.query(`CREATE TABLE users (LIKE public.users INCLUDING DEFAULTS)`)
			for (const seed of SEEDS) {
				await client.query(
					`INSERT INTO users (id, name, email, platform_role) VALUES ($1, 'U', $2, $3)`,
					[seed.id, `${seed.id}@example.invalid`, seed.platformRole ?? "none"]
				)
				await client.query(
					`INSERT INTO enp_profiles (user_id, sub_org_id, first_name, last_name, certificate_status,
					commission_certificate_status, roll_no, npn_commission_no, commission_valid_until,
					sc_commission_status, lawyer_verification_status, updated_at)
				 VALUES ($1, 'org', 'F', 'L', $2, $3, $4, $5, $6, $7, $8, $9)`,
					[
						seed.id,
						seed.certificate,
						seed.commission,
						seed.roll,
						seed.npn,
						seed.validUntil,
						seed.sc,
						seed.lawyerVerification ?? "none",
						OLD_UPDATED_AT,
					]
				)
			}
		})

		after(async () => {
			await client.query("ROLLBACK")
			const { rows } = await client.query(`SELECT 1 FROM pg_namespace WHERE nspname = '${SCHEMA}'`)
			await client.end()
			assert.equal(rows.length, 0, "the scratch schema must not outlive the test")
		})

		it("approves exactly the rows the discriminator selects", async () => {
			await client.query(sql)
			const after = await statuses()
			for (const seed of SEEDS) {
				const row = after.get(seed.id)!
				const expected = EXPECT_BACKFILLED.has(seed.id) ? "approved" : seed.commission
				assert.equal(row.commission_certificate_status, expected, seed.id)
				if (!EXPECT_BACKFILLED.has(seed.id)) {
					assert.equal(row.updated_at, OLD_UPDATED_AT, `${seed.id} untouched`)
				}
			}
		})

		it("does not backfill a course-certified lawyer with self-entered roll, NPN and a future date", async () => {
			const row = (await statuses()).get("lawyer")!
			assert.equal(
				row.commission_certificate_status,
				LAWYER_WITH_ENP_CREDENTIALS_IS_BACKFILLED ? "approved" : "none",
				"the admin rule calls a not-approved, course-certified profile a lawyer, whatever it entered"
			)
		})

		it("an admin-page ENP is never a candidate: it is already approved, so nothing changes", async () => {
			const after = await statuses()
			for (const id of ["admin_enp", "staff_approved"]) {
				assert.equal(after.get(id)!.commission_certificate_status, "approved", id)
				assert.equal(after.get(id)!.updated_at, OLD_UPDATED_AT, id)
			}
			assert.equal(after.get("staff_none")!.commission_certificate_status, "none")
		})

		it("backs up the previous status and updated_at of the changed rows only", async () => {
			const rows = await backup()
			assert.deepEqual(rows.map(r => r.user_id).toSorted(), [...EXPECT_BACKFILLED].toSorted())
			for (const row of rows) {
				assert.equal(row.previous_commission_certificate_status, "none")
				assert.equal(row.previous_updated_at, OLD_UPDATED_AT)
				assert.ok(row.backed_up_at instanceof Date)
			}
		})

		it("is idempotent: a second run changes and backs up nothing more", async () => {
			const statusesBefore = await statuses()
			const backupBefore = await backup()
			await client.query(sql)
			assert.deepEqual([...(await statuses())], [...statusesBefore])
			assert.deepEqual(await backup(), backupBefore)
		})

		it("the revert query from the header restores every changed row, and only those", async () => {
			const revert = revertFromHeader(sql)
			assert.match(revert, /^UPDATE "enp_profiles" e/)
			const result = await client.query(revert)
			assert.equal(result.rowCount, EXPECT_BACKFILLED.size)
			const after = await statuses()
			for (const seed of SEEDS) {
				const row = after.get(seed.id)!
				assert.equal(row.commission_certificate_status, seed.commission, seed.id)
				assert.equal(row.updated_at, OLD_UPDATED_AT, seed.id)
			}
			// A revert is itself a no-op the second time (nothing is 'approved' from the backup now,
			// except the row that was approved before the backfill and was never backed up).
			assert.equal((await client.query(revert)).rowCount, 0)
		})
	}
)
