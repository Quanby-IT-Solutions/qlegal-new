/**
 * Backfill session Qredits for appointments paid/accepted under the old end-session
 * charge policy but missing `session_*` ledger rows (Incomplete / Void Entries show "—").
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 node --import tsx scripts/backfill-quote-paid-qredits.mts
 *   pnpm exec nest build
 *   node --import tsx scripts/backfill-quote-paid-qredits.mts
 *
 * Optional: APPOINTMENT_IDS=id1,id2 to limit to specific appointments.
 */
import "reflect-metadata"

import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const appointmentIdsFilter = (process.env.APPOINTMENT_IDS ?? "")
	.split(",")
	.map(s => s.trim())
	.filter(Boolean)

/** Matches APPOINTMENT_QREDIT_CHARGE_TYPES in qredit-charge-summary.ts */
const SESSION_CHARGE_TYPES = [
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"ren_reschedule",
] as const

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	const params: string[] = []
	let filterSql = ""
	if (appointmentIdsFilter.length > 0) {
		params.push(...appointmentIdsFilter)
		filterSql = `AND a.id IN (${appointmentIdsFilter.map((_, i) => `$${i + 1}`).join(", ")})`
	}

	const chargeTypeList = SESSION_CHARGE_TYPES.map(t => `'${t}'`).join(", ")

	const { rows } = await pool.query<{
		appointment_id: string
		enp_email: string
		status: string
		confirmed_at: Date
		incomplete_acts: number
		void_acts: number
	}>(
		`
		SELECT
			a.id AS appointment_id,
			enp.email AS enp_email,
			a.status,
			a.confirmed_at,
			COALESCE((
				SELECT count(*)::int
				FROM registry_acts ra
				WHERE ra.appointment_id = a.id AND ra.completion_status = 'incomplete'
			), 0) AS incomplete_acts,
			COALESCE((
				SELECT count(*)::int
				FROM registry_acts ra
				WHERE ra.appointment_id = a.id AND ra.completion_status = 'void'
			), 0) AS void_acts
		FROM appointments a
		JOIN users enp ON enp.id = a.enp_user_id
		WHERE a.confirmed_at IS NOT NULL
		  AND NOT EXISTS (
			SELECT 1
			FROM client_token_ledger l
			WHERE l.appointment_id = a.id
			  AND l.entry_type IN (${chargeTypeList})
		  )
		  ${filterSql}
		ORDER BY a.confirmed_at ASC
		`,
		params
	)

	console.log(
		JSON.stringify({
			event: "backfill_quote_paid_qredits_candidates",
			dryRun,
			count: rows.length,
			rows: rows.map(r => ({
				appointmentId: r.appointment_id,
				enpEmail: r.enp_email,
				status: r.status,
				confirmedAt: r.confirmed_at,
				incompleteActs: r.incomplete_acts,
				voidActs: r.void_acts,
			})),
		})
	)

	await pool.end()

	if (dryRun || rows.length === 0) return

	console.log(JSON.stringify({ event: "backfill_quote_paid_qredits_nest_boot" }))
	const { existsSync } = await import("node:fs")
	const useDist = existsSync(resolve(__dirname, "../dist/app.module.js"))
	if (!useDist) {
		throw new Error("Build the backend first (pnpm exec nest build) so dist/ is available")
	}
	const { NestFactory } = await import("@nestjs/core")
	const { AppModule } = await import("../dist/app.module.js")
	const { TokensService } = await import("../dist/modules/v1/tokens/tokens.service.js")

	const app = await NestFactory.createApplicationContext(AppModule, {
		logger: ["error", "warn", "log"],
	})

	let failures = 0
	try {
		const tokens = app.get(TokensService)
		for (const row of rows) {
			try {
				console.log(
					JSON.stringify({
						event: "backfill_quote_paid_qredits_start",
						appointmentId: row.appointment_id,
					})
				)
				const result = await tokens.chargeEnpQreditsForPaidQuote(row.appointment_id, {
					chargePhase: "quote_paid_backfill",
				})
				console.log(
					JSON.stringify({
						event: "backfill_quote_paid_qredits_result",
						appointmentId: row.appointment_id,
						charged: result.charged,
						totalTokens: result.totalTokens,
						availableTokens: result.availableTokens,
						tokenDebt: result.tokenDebt,
					})
				)
			} catch (error) {
				failures += 1
				console.error(
					JSON.stringify({
						event: "backfill_quote_paid_qredits_error",
						appointmentId: row.appointment_id,
						error: error instanceof Error ? error.message : String(error),
					})
				)
			}
		}
	} finally {
		await app.close()
	}

	if (failures > 0) {
		console.error(
			JSON.stringify({
				event: "backfill_quote_paid_qredits_finished_with_errors",
				failures,
			})
		)
		process.exit(1)
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
