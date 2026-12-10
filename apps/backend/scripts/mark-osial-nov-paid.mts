/**
 * Mark Atty Osial Nov 2026 postpaid statement paid (₱1,848 / 33 billed Q; 3 free).
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' DRY_RUN=1 node --import tsx scripts/mark-osial-nov-paid.mts
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/mark-osial-nov-paid.mts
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
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()
const statementId =
	(process.env.STATEMENT_ID ?? "2887f899-e93b-4b8c-8005-6de56bd14a86").trim()
const expectedEmail = "rolindo.osial@juatcolawoffices.com.ph"
const expectedAmountPhp = 1848
const expectedUsageTokens = 33
const expectedProjectRef = "dolmsdzbzysewsrimbby"
const note =
	"External payment received — settle Nov 2026 postpaid offline (Atty Osial)."

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	if (projectRef !== expectedProjectRef) {
		throw new Error(
			`Refusing to run: expected qsign-prod projectRef ${expectedProjectRef}, got ${projectRef}`
		)
	}

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows } = await pool.query<{
			id: string
			user_id: string
			email: string | null
			status: string
			amount_php: number
			amount_paid_php: number
			usage_tokens: number
		}>(
			`SELECT s.id, s.user_id, u.email, s.status, s.amount_php, s.amount_paid_php, s.usage_tokens
			 FROM postpaid_statements s
			 LEFT JOIN users u ON u.id = s.user_id
			 WHERE s.id = $1
			 LIMIT 1`,
			[statementId]
		)
		const row = rows[0]
		if (!row) throw new Error(`Statement not found: ${statementId}`)
		if ((row.email ?? "").toLowerCase() !== expectedEmail) {
			throw new Error(`Email mismatch: ${row.email}`)
		}
		if (row.amount_php !== expectedAmountPhp) {
			throw new Error(`Amount mismatch: ${row.amount_php}`)
		}
		if (row.usage_tokens !== expectedUsageTokens) {
			throw new Error(`Usage mismatch: ${row.usage_tokens}`)
		}
		if (!["pending_issue", "issued", "overdue"].includes(row.status)) {
			if (row.status === "paid" || row.status === "settled") {
				console.log(
					JSON.stringify({
						event: "already_settled",
						dryRun,
						projectRef,
						statementId,
						status: row.status,
					})
				)
				return
			}
			throw new Error(`Unexpected status: ${row.status}`)
		}

		console.log(
			JSON.stringify({
				event: "precheck",
				dryRun,
				projectRef,
				statementId,
				email: row.email,
				status: row.status,
				amountPhp: row.amount_php,
				amountPaidPhp: row.amount_paid_php,
				usageTokens: row.usage_tokens,
			})
		)

		if (dryRun) return

		if (!existsSync(resolve(__dirname, "../dist/app.module.js"))) {
			throw new Error("Build the backend first (pnpm exec nest build)")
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
				adminMarkStatementPaid: (
					statementId: string,
					actorUserId: string,
					note?: string,
					options?: { expectedStatus?: string; actorRole?: string | null }
				) => Promise<{ status: string; amountPaidPhp: number; amountPhp: number }>
			}
			const view = await postpaid.adminMarkStatementPaid(
				statementId,
				actorUserId,
				note,
				{ expectedStatus: row.status, actorRole: "super_admin" }
			)
			console.log(
				JSON.stringify({
					event: "marked_paid",
					projectRef,
					statementId,
					status: view.status,
					amountPaidPhp: view.amountPaidPhp,
					amountPhp: view.amountPhp,
				})
			)
		} finally {
			await app.close()
		}

		const verify = await pool.query<{
			status: string
			amount_php: number
			amount_paid_php: number
		}>(`SELECT status, amount_php, amount_paid_php FROM postpaid_statements WHERE id = $1`, [
			statementId,
		])
		const v = verify.rows[0]
		console.log(JSON.stringify({ event: "verify", projectRef, row: v }))
		if (!v || v.status !== "settled" || v.amount_paid_php !== expectedAmountPhp) {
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
