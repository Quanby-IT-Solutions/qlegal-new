/**
 * Set due_at to 10 Dec 2026 (Manila midnight) for open postpaid statements
 * already issued early in Dec 2026 (old grace-days due ~Dec 7/8).
 *
 * Also reverts premature `overdue` → `issued` and clears wallet suspension when
 * no other overdue statement remains for that wallet.
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 node --import tsx scripts/backfill-dec-2026-postpaid-due-to-10th.mts
 *   node --import tsx scripts/backfill-dec-2026-postpaid-due-to-10th.mts
 *
 * Optional: ENV_FILE=/path/to/.env (default: apps/backend/.env)
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
const envFile = process.env.ENV_FILE?.trim() || resolve(__dirname, "../.env")
config({ path: envFile })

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
				envFile,
				projectRef,
				targetDueAt: TARGET_DUE_AT.toISOString(),
				issuedFrom: ISSUED_FROM.toISOString(),
				issuedBefore: ISSUED_BEFORE.toISOString(),
			})
		)

		const { rows } = await pool.query<{
			id: string
			user_id: string
			workspace_sub_org_id: string
			status: string
			issued_at: Date
			due_at: Date | null
			amount_php: number
			billing_scope: string
			email: string | null
			postpaid_suspended_at: Date | null
		}>(
			`SELECT s.id, s.user_id, s.workspace_sub_org_id, s.status, s.issued_at, s.due_at,
			        s.amount_php, s.billing_scope, u.email, w.postpaid_suspended_at
			 FROM postpaid_statements s
			 LEFT JOIN users u ON u.id = s.user_id
			 LEFT JOIN client_token_wallets w
			   ON w.user_id = s.user_id AND w.workspace_sub_org_id = s.workspace_sub_org_id
			 WHERE s.status IN ('issued', 'overdue')
			   AND s.issued_at >= $1
			   AND s.issued_at < $2
			   AND s.due_at IS DISTINCT FROM $3
			 ORDER BY s.issued_at ASC, s.id ASC`,
			[ISSUED_FROM, ISSUED_BEFORE, TARGET_DUE_AT]
		)

		for (const row of rows) {
			console.log(
				JSON.stringify({
					event: "candidate",
					statementId: row.id,
					email: row.email,
					userId: row.user_id,
					status: row.status,
					willRevertToIssued: row.status === "overdue",
					billingScope: row.billing_scope,
					amountPhp: row.amount_php,
					issuedAt: row.issued_at?.toISOString?.() ?? row.issued_at,
					oldDueAt: row.due_at?.toISOString?.() ?? row.due_at,
					newDueAt: TARGET_DUE_AT.toISOString(),
					suspendedAt: row.postpaid_suspended_at?.toISOString?.() ?? null,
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

		const client = await pool.connect()
		try {
			await client.query("BEGIN")

			const ids = rows.map(r => r.id)
			const updated = await client.query<{ id: string; status: string }>(
				`UPDATE postpaid_statements
				 SET due_at = $1,
				     status = CASE WHEN status = 'overdue' THEN 'issued' ELSE status END,
				     updated_at = NOW()
				 WHERE id = ANY($2::text[])
				 RETURNING id, status`,
				[TARGET_DUE_AT, ids]
			)

			console.log(
				JSON.stringify({
					event: "updated_statements",
					count: updated.rowCount ?? 0,
					ids: updated.rows.map(r => r.id),
				})
			)

			const wallets = new Map<string, { userId: string; workspaceSubOrgId: string }>()
			for (const row of rows) {
				wallets.set(`${row.user_id}\0${row.workspace_sub_org_id}`, {
					userId: row.user_id,
					workspaceSubOrgId: row.workspace_sub_org_id,
				})
			}

			const lifted: string[] = []
			for (const { userId, workspaceSubOrgId } of wallets.values()) {
				const { rows: stillOverdue } = await client.query<{ id: string }>(
					`SELECT id FROM postpaid_statements
					 WHERE user_id = $1
					   AND workspace_sub_org_id = $2
					   AND status = 'overdue'
					 LIMIT 1`,
					[userId, workspaceSubOrgId]
				)
				if (stillOverdue.length > 0) {
					console.log(
						JSON.stringify({
							event: "keep_suspended",
							userId,
							workspaceSubOrgId,
							reason: "other_overdue_remains",
							overdueStatementId: stillOverdue[0].id,
						})
					)
					continue
				}

				const cleared = await client.query<{ user_id: string }>(
					`UPDATE client_token_wallets
					 SET postpaid_suspended_at = NULL, updated_at = NOW()
					 WHERE user_id = $1
					   AND workspace_sub_org_id = $2
					   AND postpaid_suspended_at IS NOT NULL
					 RETURNING user_id`,
					[userId, workspaceSubOrgId]
				)
				if ((cleared.rowCount ?? 0) > 0) {
					lifted.push(userId)
					console.log(
						JSON.stringify({
							event: "lifted_suspension",
							userId,
							workspaceSubOrgId,
						})
					)
				}
			}

			await client.query("COMMIT")
			console.log(
				JSON.stringify({
					event: "backfill_done",
					statementsUpdated: updated.rowCount ?? 0,
					suspensionsLifted: lifted.length,
				})
			)
		} catch (err) {
			await client.query("ROLLBACK")
			throw err
		} finally {
			client.release()
		}
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
