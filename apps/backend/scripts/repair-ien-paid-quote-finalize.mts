/**
 * Repair IEN document reviews stuck at quote_sent after external/online payment already
 * confirmed the staging appointment (client never called acceptQuote).
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 DATABASE_URL='…' node --import tsx scripts/repair-ien-paid-quote-finalize.mts
 *   DATABASE_URL='…' node --import tsx scripts/repair-ien-paid-quote-finalize.mts
 *
 * Optional: APPOINTMENT_IDS=id1,id2 to limit to specific quote appointments.
 */
import "reflect-metadata"
import { config } from "dotenv"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const appointmentIdsFilter = (process.env.APPOINTMENT_IDS ?? "")
	.split(",")
	.map(s => s.trim())
	.filter(Boolean)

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

	const { rows } = await pool.query<{
		review_id: string
		appointment_id: string
		enp_email: string
		client_email: string
	}>(
		`
		SELECT
			drr.id AS review_id,
			a.id AS appointment_id,
			enp.email AS enp_email,
			client.email AS client_email
		FROM document_review_requests drr
		JOIN appointments a ON a.id = drr.quote_appointment_id
		JOIN users enp ON enp.id = drr.enp_user_id
		JOIN users client ON client.id = drr.client_user_id
		JOIN LATERAL (
			SELECT status
			FROM payment_intents
			WHERE appointment_id = a.id
			  AND purpose = 'meeting_session'
			ORDER BY updated_at DESC
			LIMIT 1
		) pi ON true
		WHERE drr.session_mode = 'in_person'
		  AND drr.status = 'quote_sent'
		  AND a.status = 'confirmed'
		  AND pi.status = 'succeeded'
		  AND COALESCE(drr.appointment_purpose, 'notarization') <> 'consultation'
		  ${filterSql}
		ORDER BY a.confirmed_at ASC NULLS LAST
		`,
		params
	)

	console.log(
		JSON.stringify({
			event: "repair_ien_paid_quote_candidates",
			dryRun,
			count: rows.length,
			rows,
		})
	)

	await pool.end()

	if (dryRun || rows.length === 0) return

	console.log(JSON.stringify({ event: "repair_ien_paid_quote_nest_boot" }))
	// Prefer compiled dist — tsx + Nest module scan can fail on Reflect metadata.
	const { existsSync } = await import("node:fs")
	const useDist = existsSync(resolve(__dirname, "../dist/app.module.js"))
	if (!useDist) {
		throw new Error("Build the backend first (pnpm exec nest build) so dist/ is available")
	}
	const { NestFactory } = await import("@nestjs/core")
	const { AppModule } = await import("../dist/app.module.js")
	const { DocumentReviewRequestsService } = await import(
		"../dist/modules/v1/document-review-requests/document-review-requests.service.js"
	)

	const app = await NestFactory.createApplicationContext(AppModule, {
		logger: ["error", "warn", "log"],
	})

	try {
		const reviews = app.get(DocumentReviewRequestsService)
		for (const row of rows) {
			try {
				console.log(
					JSON.stringify({
						event: "repair_ien_paid_quote_start",
						appointmentId: row.appointment_id,
						reviewId: row.review_id,
					})
				)
				const ok = await reviews.finalizeInPersonQuoteAfterOnlinePayment(row.appointment_id)
				console.log(
					JSON.stringify({
						event: "repair_ien_paid_quote_result",
						appointmentId: row.appointment_id,
						reviewId: row.review_id,
						finalized: ok,
					})
				)
			} catch (error) {
				console.error(
					JSON.stringify({
						event: "repair_ien_paid_quote_error",
						appointmentId: row.appointment_id,
						reviewId: row.review_id,
						error: error instanceof Error ? error.message : String(error),
					})
				)
			}
		}
	} finally {
		await app.close()
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
