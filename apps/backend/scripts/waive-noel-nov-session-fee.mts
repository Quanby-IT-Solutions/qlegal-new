/**
 * Waive Noel Bautista's Nov 2026 session-fee (1 Qredit / ₱56) so the statement voids.
 *
 * Usage (from apps/backend):
 *   pnpm exec nest build   # if dist/ missing
 *   DRY_RUN=1 ENV_FILE=../../packages/db/.env node --import tsx scripts/waive-noel-nov-session-fee.mts
 *   ENV_FILE=../../packages/db/.env node --import tsx scripts/waive-noel-nov-session-fee.mts
 */
import "reflect-metadata"

import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
const envFile = process.env.ENV_FILE?.trim() || resolve(__dirname, "../../packages/db/.env")
config({ path: envFile })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()

const EMAIL = "noelbautista.tsulaw@gmail.com"
const STATEMENT_ID = "41999b45-e305-47bb-9c85-1263a7b50138"
const LEDGER_ID = "3aab9061-32a8-47cf-a64e-56bc6099a9cb"
const REASON = "Admin waive — November session fee forgiven; ENP not required to pay."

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
		const { rows: stmts } = await pool.query<{
			id: string
			user_id: string
			workspace_sub_org_id: string
			status: string
			usage_tokens: number
			amount_php: number
			email: string | null
		}>(
			`SELECT s.id, s.user_id, s.workspace_sub_org_id, s.status, s.usage_tokens, s.amount_php, u.email
			 FROM postpaid_statements s
			 LEFT JOIN users u ON u.id = s.user_id
			 WHERE s.id = $1`,
			[STATEMENT_ID]
		)
		const stmt = stmts[0]
		if (!stmt) throw new Error(`Statement not found: ${STATEMENT_ID}`)
		if (stmt.email !== EMAIL) {
			throw new Error(`Email mismatch: expected ${EMAIL}, got ${stmt.email}`)
		}

		const { rows: ledgers } = await pool.query<{
			id: string
			entry_type: string
			postpaid_tokens: number
			postpaid_statement_id: string | null
		}>(
			`SELECT id, entry_type, postpaid_tokens, postpaid_statement_id
			 FROM client_token_ledger WHERE id = $1`,
			[LEDGER_ID]
		)
		const ledger = ledgers[0]
		if (!ledger) throw new Error(`Ledger not found: ${LEDGER_ID}`)
		if (ledger.postpaid_statement_id !== STATEMENT_ID) {
			throw new Error(
				`Ledger not on statement: got ${ledger.postpaid_statement_id}, expected ${STATEMENT_ID}`
			)
		}

		const { rows: existingWaives } = await pool.query<{ id: string; status: string }>(
			`SELECT id, status FROM postpaid_waive_requests
			 WHERE ledger_entry_id = $1
			 ORDER BY created_at DESC`,
			[LEDGER_ID]
		)

		console.log(
			JSON.stringify({
				event: "precheck",
				dryRun,
				envFile,
				projectRef,
				statement: {
					id: stmt.id,
					status: stmt.status,
					usageTokens: stmt.usage_tokens,
					amountPhp: stmt.amount_php,
					email: stmt.email,
				},
				ledger: {
					id: ledger.id,
					entryType: ledger.entry_type,
					postpaidTokens: ledger.postpaid_tokens,
				},
				existingWaives,
			})
		)

		if (stmt.status === "void" && Number(ledger.postpaid_tokens) === 0) {
			console.log(JSON.stringify({ event: "already_waived" }))
			return
		}

		if (dryRun) {
			console.log(JSON.stringify({ event: "dry_run_ok" }))
			return
		}

		if (!existsSync(resolve(__dirname, "../dist/app.module.js"))) {
			throw new Error("Build the backend first (pnpm exec nest build)")
		}

		let requestId =
			existingWaives.find(w => w.status === "pending")?.id ??
			existingWaives.find(w => w.status === "approved")?.id ??
			null

		if (existingWaives.some(w => w.status === "approved") && Number(ledger.postpaid_tokens) === 0) {
			console.log(JSON.stringify({ event: "already_approved", requestId }))
			return
		}

		if (!requestId || existingWaives.find(w => w.id === requestId)?.status !== "pending") {
			const { rows: inserted } = await pool.query<{ id: string }>(
				`INSERT INTO postpaid_waive_requests (
					user_id, workspace_sub_org_id, ledger_entry_id,
					requested_tokens, status, reason, created_at, updated_at
				) VALUES ($1, $2, $3, $4, 'pending', $5, NOW(), NOW())
				RETURNING id`,
				[
					stmt.user_id,
					stmt.workspace_sub_org_id,
					LEDGER_ID,
					Math.max(1, Math.floor(Number(ledger.postpaid_tokens))),
					REASON,
				]
			)
			requestId = inserted[0]?.id ?? null
			if (!requestId) throw new Error("Failed to insert pending waive")
			console.log(JSON.stringify({ event: "waive_created", requestId }))
		} else {
			console.log(JSON.stringify({ event: "waive_reuse_pending", requestId }))
		}

		const { NestFactory } = await import("@nestjs/core")
		const { AppModule } = await import("../dist/app.module.js")
		const { PostpaidService } = await import("../dist/modules/v1/postpaid/postpaid.service.js")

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
		} finally {
			await app.close()
		}

		const { rows: verify } = await pool.query<{
			status: string
			usage_tokens: number
			amount_php: number
			postpaid_tokens: number
			waive_status: string | null
		}>(
			`SELECT ps.status, ps.usage_tokens, ps.amount_php,
			        l.postpaid_tokens,
			        wr.status AS waive_status
			 FROM postpaid_statements ps
			 JOIN client_token_ledger l ON l.id = $2
			 LEFT JOIN LATERAL (
			   SELECT status FROM postpaid_waive_requests
			   WHERE ledger_entry_id = $2 AND status = 'approved'
			   ORDER BY decided_at DESC NULLS LAST
			   LIMIT 1
			 ) wr ON true
			 WHERE ps.id = $1`,
			[STATEMENT_ID, LEDGER_ID]
		)
		const v = verify[0]
		console.log(JSON.stringify({ event: "verify", projectRef, row: v }))
		if (
			!v ||
			v.status !== "void" ||
			Number(v.usage_tokens) !== 0 ||
			Number(v.amount_php) !== 0 ||
			Number(v.postpaid_tokens) !== 0 ||
			v.waive_status !== "approved"
		) {
			throw new Error(`Verify failed: ${JSON.stringify(v)}`)
		}
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
