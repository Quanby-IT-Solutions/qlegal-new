/**
 * Set due_at to 10 Dec 2026 (Manila midnight) for open postpaid statements
 * already issued early in Dec 2026 (old grace-days due ~Dec 8).
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 node --import tsx scripts/backfill-dec-2026-postpaid-due-to-10th.mts
 *   node --import tsx scripts/backfill-dec-2026-postpaid-due-to-10th.mts
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

/** Dec 10 2026 00:00 Asia/Manila */
const TARGET_DUE_AT = new Date("2026-12-09T16:00:00.000Z")
/**
 * Inclusive lower bound for the Dec billing batch.
 * Prod issued at ~2026-11-30T08:00Z (still the Dec 1 run clock), before Manila Dec 1 midnight.
 */
const ISSUED_FROM = new Date("2026-11-30T00:00:00.000Z")
/** Dec 10 2026 00:00 Asia/Manila (exclusive) — leave late Dec issues alone */
const ISSUED_BEFORE = new Date("2026-12-09T16:00:00.000Z")

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		console.log(
			JSON.stringify({
				event: "backfill_dec_2026_postpaid_due_start",
				dryRun,
				projectRef,
				targetDueAt: TARGET_DUE_AT.toISOString(),
				issuedFrom: ISSUED_FROM.toISOString(),
				issuedBefore: ISSUED_BEFORE.toISOString(),
			})
		)

		const { rows } = await pool.query<{
			id: string
			user_id: string
			status: string
			issued_at: Date
			due_at: Date | null
			amount_php: number
			billing_scope: string
		}>(
			`SELECT id, user_id, status, issued_at, due_at, amount_php, billing_scope
			 FROM postpaid_statements
			 WHERE status IN ('issued', 'overdue')
			   AND issued_at >= $1
			   AND issued_at < $2
			   AND due_at IS DISTINCT FROM $3
			 ORDER BY issued_at ASC, id ASC`,
			[ISSUED_FROM, ISSUED_BEFORE, TARGET_DUE_AT]
		)

		for (const row of rows) {
			console.log(
				JSON.stringify({
					event: "candidate",
					statementId: row.id,
					userId: row.user_id,
					status: row.status,
					billingScope: row.billing_scope,
					amountPhp: row.amount_php,
					issuedAt: row.issued_at?.toISOString?.() ?? row.issued_at,
					oldDueAt: row.due_at?.toISOString?.() ?? row.due_at,
					newDueAt: TARGET_DUE_AT.toISOString(),
				})
			)
		}

		console.log(JSON.stringify({ event: "candidate_count", count: rows.length }))

		if (dryRun) {
			console.log(JSON.stringify({ event: "dry_run_ok" }))
			return
		}

		if (rows.length === 0) {
			console.log(JSON.stringify({ event: "nothing_to_update" }))
			return
		}

		const ids = rows.map(r => r.id)
		const updated = await pool.query(
			`UPDATE postpaid_statements
			 SET due_at = $1, updated_at = NOW()
			 WHERE id = ANY($2::text[])
			 RETURNING id`,
			[TARGET_DUE_AT, ids]
		)

		console.log(
			JSON.stringify({
				event: "updated",
				count: updated.rowCount ?? 0,
				ids: updated.rows.map((r: { id: string }) => r.id),
			})
		)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
