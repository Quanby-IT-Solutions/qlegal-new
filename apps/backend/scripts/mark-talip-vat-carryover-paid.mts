/**
 * Mark Atty Talip's ₱222 October VAT shortfall carryover statement paid.
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/mark-talip-vat-carryover-paid.mts
 *   DATABASE_URL='…notario-legit…' node --import tsx scripts/mark-talip-vat-carryover-paid.mts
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
	(process.env.STATEMENT_ID ?? "ebf91dda-af3f-448d-9eac-b94aa722b0b6").trim()
const expectedUserId = "GutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx"
const expectedAmountPhp = 222
const note =
	"External bank transfer — settle October VAT shortfall carryover (₱222)."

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
		}>(
			`SELECT id, user_id, status, amount_php, amount_paid_php
			 FROM postpaid_statements WHERE id = $1 LIMIT 1`,
			[statementId]
		)
		const row = rows[0]
		if (!row) throw new Error(`Statement not found: ${statementId}`)
		if (row.user_id !== expectedUserId) {
			throw new Error(`User mismatch: ${row.user_id}`)
		}
		if (row.amount_php !== expectedAmountPhp) {
			throw new Error(`Amount mismatch: ${row.amount_php}`)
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
		console.log(JSON.stringify({ event: "verify", projectRef, row: verify.rows[0] }))
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
