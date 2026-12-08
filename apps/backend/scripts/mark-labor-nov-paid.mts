/**
 * Mark Atty Labor Nov 2026 postpaid statement paid (₱5,320 / 95 Q).
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/mark-labor-nov-paid.mts
 *   DATABASE_URL='…notario-legit…' node --import tsx scripts/mark-labor-nov-paid.mts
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
	(process.env.STATEMENT_ID ?? "0549d402-d2d3-4240-9293-252ca2c7172b").trim()
const expectedUserId = "zYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs"
const expectedAmountPhp = 5320
const note =
	"External payment received — settle Nov 2026 postpaid (BI-2026-0162 matched ₱5,320)."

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
		const { rows } = await pool.query<{
			id: string
			user_id: string
			status: string
			amount_php: number
			amount_paid_php: number
			usage_tokens: number
		}>(
			`SELECT id, user_id, status, amount_php, amount_paid_php, usage_tokens
			 FROM postpaid_statements WHERE id = $1 LIMIT 1`,
			[statementId]
		)
		const row = rows[0]
		if (!row) throw new Error(`Statement not found: ${statementId}`)
		if (row.user_id !== expectedUserId) throw new Error(`User mismatch: ${row.user_id}`)
		if (row.amount_php !== expectedAmountPhp) {
			throw new Error(`Amount mismatch: ${row.amount_php}`)
		}
		if (row.usage_tokens !== 95) {
			throw new Error(`Usage mismatch: ${row.usage_tokens}`)
		}

		console.log(
			JSON.stringify({
				event: "precheck",
				dryRun,
				projectRef,
				statementId,
				status: row.status,
				amountPhp: row.amount_php,
				amountPaidPhp: row.amount_paid_php,
				usageTokens: row.usage_tokens,
			})
		)

		if (dryRun) return

		if (row.status === "paid" || row.status === "settled") {
			console.log(JSON.stringify({ event: "already_settled", status: row.status }))
			return
		}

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
		if (!v || v.status !== "settled" || v.amount_paid_php !== 5320) {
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
