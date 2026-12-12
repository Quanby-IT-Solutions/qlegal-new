/**
 * Align Atty Labor Nov 2026 postpaid statement with Billing ₱5,320 (95 Q).
 *
 * qsign-prod: recreate+approve OMNIBUS 2Q waive (prior was cancelled).
 * notario-legit: approve existing pending OMNIBUS + img20261112 waives.
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' MODE=qsign node --import tsx scripts/fix-labor-nov-waive-gap.mts
 *   DATABASE_URL='…notario-legit…' MODE=legit node --import tsx scripts/fix-labor-nov-waive-gap.mts
 */
import "reflect-metadata"

import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const mode = (process.env.MODE ?? "").trim() as "qsign" | "legit" | ""
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()

const STATEMENT_ID = "0549d402-d2d3-4240-9293-252ca2c7172b"
const OMNIBUS_LEDGER_ID = "754fdd7f-31c9-4432-9790-ead0217e2ced"
const LABOR_USER_ID = "zYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs"
const WORKSPACE_ID = "6b45720d-81f2-4410-9017-e7e686144878"
const REASON =
	"technical issue. client cannot sign electronically. start button and click to sign unclickable"

const LEGIT_PENDING_WAIVE_IDS = [
	"81a88ac0-708e-43c2-a527-7a3591e85ae2", // OMNIBUS 2Q
	"a09b19e3-f2a7-427e-9568-b0b6af208470", // img20261112 1Q
	"bd7f8dd7-5329-4daf-974a-8a09acc9e1cd", // img20261112 1Q
]

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	if (mode !== "qsign" && mode !== "legit") {
		throw new Error("MODE must be qsign or legit")
	}

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows: stmts } = await pool.query<{
			usage_tokens: number
			amount_php: number
			status: string
		}>(
			`SELECT usage_tokens, amount_php, status FROM postpaid_statements WHERE id = $1`,
			[STATEMENT_ID]
		)
		const stmt = stmts[0]
		if (!stmt) throw new Error(`Statement not found: ${STATEMENT_ID}`)

		const { rows: ledgers } = await pool.query<{ postpaid_tokens: number }>(
			`SELECT postpaid_tokens FROM client_token_ledger WHERE id = $1`,
			[OMNIBUS_LEDGER_ID]
		)
		if (!ledgers[0]) throw new Error(`Ledger not found: ${OMNIBUS_LEDGER_ID}`)

		console.log(
			JSON.stringify({
				event: "precheck",
				dryRun,
				mode,
				projectRef,
				statement: stmt,
				omnibusPostpaidTokens: ledgers[0].postpaid_tokens,
			})
		)

		if (stmt.usage_tokens === 95 && stmt.amount_php === 5320) {
			console.log(JSON.stringify({ event: "already_aligned", projectRef }))
			return
		}

		if (dryRun) return

		if (!existsSync(resolve(__dirname, "../dist/app.module.js"))) {
			throw new Error("Build the backend first (pnpm exec nest build)")
		}

		const waiveIdsToApprove: string[] = []

		if (mode === "qsign") {
			const { rows: active } = await pool.query<{ id: string; status: string }>(
				`SELECT id, status FROM postpaid_waive_requests
				 WHERE ledger_entry_id = $1 AND status IN ('pending', 'approved')
				 LIMIT 1`,
				[OMNIBUS_LEDGER_ID]
			)
			if (active[0]?.status === "approved") {
				console.log(JSON.stringify({ event: "omnibus_already_approved", id: active[0].id }))
			} else if (active[0]?.status === "pending") {
				waiveIdsToApprove.push(active[0].id)
			} else {
				const { rows: inserted } = await pool.query<{ id: string }>(
					`INSERT INTO postpaid_waive_requests (
						user_id, workspace_sub_org_id, ledger_entry_id,
						requested_tokens, status, reason, created_at, updated_at
					) VALUES ($1, $2, $3, 2, 'pending', $4, NOW(), NOW())
					RETURNING id`,
					[LABOR_USER_ID, WORKSPACE_ID, OMNIBUS_LEDGER_ID, REASON]
				)
				const newId = inserted[0]?.id
				if (!newId) throw new Error("Failed to insert pending waive")
				console.log(JSON.stringify({ event: "waive_recreated", id: newId }))
				waiveIdsToApprove.push(newId)
			}
		} else {
			for (const id of LEGIT_PENDING_WAIVE_IDS) {
				const { rows } = await pool.query<{ id: string; status: string }>(
					`SELECT id, status FROM postpaid_waive_requests WHERE id = $1`,
					[id]
				)
				const row = rows[0]
				if (!row) throw new Error(`Waive not found on legit: ${id}`)
				if (row.status === "approved") {
					console.log(JSON.stringify({ event: "already_approved_skip", id }))
					continue
				}
				if (row.status !== "pending") {
					throw new Error(`Waive ${id} status=${row.status}; expected pending`)
				}
				waiveIdsToApprove.push(id)
			}
		}

		const { NestFactory } = await import("@nestjs/core")
		const { AppModule } = await import("../dist/app.module.js")
		const { PostpaidService } = await import(
			"../dist/modules/v1/postpaid/postpaid.service.js"
		)

		const app = await NestFactory.createApplicationContext(AppModule, {
			logger: ["error", "warn", "log"],
		})
		try {
			const postpaid = app.get(PostpaidService) as {
				adminApproveWaiveRequest: (input: {
					requestId: string
					actorUserId: string
					actorRole?: string | null
					expectedStatus?: "pending"
				}) => Promise<{ status: string; requestedTokens: number }>
			}

			for (const requestId of waiveIdsToApprove) {
				const view = await postpaid.adminApproveWaiveRequest({
					requestId,
					actorUserId,
					actorRole: "super_admin",
					expectedStatus: "pending",
				})
				console.log(
					JSON.stringify({
						event: "waive_approved",
						requestId,
						status: view.status,
						requestedTokens: view.requestedTokens,
					})
				)
			}
		} finally {
			await app.close()
		}

		const verify = await pool.query<{
			usage_tokens: number
			amount_php: number
			status: string
			omnibus_tokens: number
		}>(
			`SELECT ps.usage_tokens, ps.amount_php, ps.status,
			        l.postpaid_tokens AS omnibus_tokens
			 FROM postpaid_statements ps
			 CROSS JOIN client_token_ledger l
			 WHERE ps.id = $1 AND l.id = $2`,
			[STATEMENT_ID, OMNIBUS_LEDGER_ID]
		)
		const v = verify.rows[0]
		console.log(JSON.stringify({ event: "verify", projectRef, row: v }))
		if (!v || v.usage_tokens !== 95 || v.amount_php !== 5320 || v.omnibus_tokens !== 0) {
			throw new Error(
				`Verify failed: expected usage=95 amount=5320 omnibus=0, got ${JSON.stringify(v)}`
			)
		}
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
