/**
 * Relink registry_acts with appointment_id NULL to the matching appointment so
 * Entries can show session Qredits from the ledger.
 *
 * Match order (first wins):
 * 1. quicksign_projects.appointment_id for the act's qlegal-file marker
 * 2. appointment_documents.file_object_id for the same marker
 * 3. Optional TIME_HEURISTIC=1: unique same-ENP appointment within ±15 minutes
 *    whose normalized title overlaps the act title (for draft QuickSign stamps)
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 DATABASE_URL='…' node --import tsx scripts/relink-orphan-registry-acts.mts
 *   TIME_HEURISTIC=1 DATABASE_URL='…' node --import tsx scripts/relink-orphan-registry-acts.mts
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const timeHeuristic =
	process.env.TIME_HEURISTIC === "1" || process.env.TIME_HEURISTIC === "true"

function normalizeTitle(value: string | null | undefined): string {
	return (value ?? "")
		.toLowerCase()
		.replace(/\.pdf$/i, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	const { rows: orphans } = await pool.query<{
		id: string
		act_number: string
		title: string
		enp_user_id: string
		executed_at: Date
		description: string | null
		file_id: string | null
	}>(
		`
		SELECT
			ra.id,
			ra.act_number,
			ra.title,
			ra.enp_user_id,
			ra.executed_at,
			ra.description,
			substring(ra.description from 'qlegal-file:([0-9a-f-]{36})') AS file_id
		FROM registry_acts ra
		WHERE ra.appointment_id IS NULL
		ORDER BY ra.executed_at ASC NULLS LAST
		`
	)

	type Link = {
		actId: string
		actNumber: string
		appointmentId: string
		method: "quicksign" | "appointment_document" | "time_heuristic"
		ledgerTokens: number
	}
	const links: Link[] = []
	const skipped: { actId: string; actNumber: string; reason: string }[] = []

	for (const orphan of orphans) {
		let appointmentId: string | null = null
		let method: Link["method"] | null = null

		if (orphan.file_id) {
			const { rows: qs } = await pool.query<{
				appointment_id: string
				ledger_tokens: number
			}>(
				`
				SELECT qp.appointment_id,
					COALESCE((
						SELECT sum(abs(l.amount_tokens))::int
						FROM client_token_ledger l
						WHERE l.appointment_id = qp.appointment_id
						  AND l.entry_type IN (
							'session_fee','session_liveness','session_documents',
							'session_livekit','session_kyc','session_time','ren_reschedule'
						  )
					), 0) AS ledger_tokens
				FROM quicksign_projects qp
				JOIN appointments a ON a.id = qp.appointment_id
				WHERE qp.document_file_object_id = $1
				  AND qp.appointment_id IS NOT NULL
				  AND a.enp_user_id = $2
				ORDER BY qp.updated_at DESC NULLS LAST
				LIMIT 1
				`,
				[orphan.file_id, orphan.enp_user_id]
			)
			if (qs[0]?.appointment_id) {
				appointmentId = qs[0].appointment_id
				method = "quicksign"
				links.push({
					actId: orphan.id,
					actNumber: orphan.act_number,
					appointmentId,
					method,
					ledgerTokens: qs[0].ledger_tokens,
				})
				continue
			}

			const { rows: docs } = await pool.query<{
				appointment_id: string
				ledger_tokens: number
			}>(
				`
				SELECT ad.appointment_id,
					COALESCE((
						SELECT sum(abs(l.amount_tokens))::int
						FROM client_token_ledger l
						WHERE l.appointment_id = ad.appointment_id
						  AND l.entry_type IN (
							'session_fee','session_liveness','session_documents',
							'session_livekit','session_kyc','session_time','ren_reschedule'
						  )
					), 0) AS ledger_tokens
				FROM appointment_documents ad
				JOIN appointments a ON a.id = ad.appointment_id
				WHERE ad.file_object_id = $1
				  AND a.enp_user_id = $2
				  AND a.confirmed_at IS NOT NULL
				ORDER BY a.confirmed_at DESC NULLS LAST
				LIMIT 1
				`,
				[orphan.file_id, orphan.enp_user_id]
			)
			if (docs[0]?.appointment_id) {
				appointmentId = docs[0].appointment_id
				method = "appointment_document"
				links.push({
					actId: orphan.id,
					actNumber: orphan.act_number,
					appointmentId,
					method,
					ledgerTokens: docs[0].ledger_tokens,
				})
				continue
			}
		}

		if (timeHeuristic) {
			const { rows: nearby } = await pool.query<{
				id: string
				title: string
				ledger_tokens: number
				minutes_apart: number
			}>(
				`
				SELECT a.id, a.title,
					COALESCE((
						SELECT sum(abs(l.amount_tokens))::int
						FROM client_token_ledger l
						WHERE l.appointment_id = a.id
						  AND l.entry_type IN (
							'session_fee','session_liveness','session_documents',
							'session_livekit','session_kyc','session_time','ren_reschedule'
						  )
					), 0) AS ledger_tokens,
					ABS(EXTRACT(EPOCH FROM (a.confirmed_at - $2::timestamp)) / 60.0) AS minutes_apart
				FROM appointments a
				WHERE a.enp_user_id = $1
				  AND a.confirmed_at IS NOT NULL
				  AND a.confirmed_at BETWEEN ($2::timestamp - interval '15 minutes')
				                          AND ($2::timestamp + interval '15 minutes')
				ORDER BY minutes_apart ASC, a.confirmed_at DESC
				`,
				[orphan.enp_user_id, orphan.executed_at]
			)
			const actTitle = normalizeTitle(orphan.title)
			const titleMatches = nearby.filter(row => {
				const apptTitle = normalizeTitle(row.title)
				return (
					actTitle.length > 0 &&
					apptTitle.length > 0 &&
					(actTitle.includes(apptTitle) || apptTitle.includes(actTitle))
				)
			})
			const withLedger = titleMatches.filter(row => row.ledger_tokens > 0)
			const pick = withLedger.length === 1 ? withLedger[0] : titleMatches.length === 1 ? titleMatches[0] : null
			if (pick) {
				links.push({
					actId: orphan.id,
					actNumber: orphan.act_number,
					appointmentId: pick.id,
					method: "time_heuristic",
					ledgerTokens: pick.ledger_tokens,
				})
				continue
			}
		}

		skipped.push({
			actId: orphan.id,
			actNumber: orphan.act_number,
			reason: orphan.file_id
				? "no quicksign/appointment_document match"
				: "no qlegal-file marker",
		})
	}

	console.log(
		JSON.stringify({
			event: "relink_orphan_registry_acts_plan",
			dryRun,
			timeHeuristic,
			orphanCount: orphans.length,
			linkCount: links.length,
			skippedCount: skipped.length,
			links,
			skipped: skipped.slice(0, 30),
		})
	)

	if (dryRun || links.length === 0) {
		await pool.end()
		return
	}

	let updated = 0
	for (const link of links) {
		const result = await pool.query(
			`
			UPDATE registry_acts
			SET appointment_id = $1, updated_at = now()
			WHERE id = $2 AND appointment_id IS NULL
			`,
			[link.appointmentId, link.actId]
		)
		updated += result.rowCount ?? 0
		console.log(
			JSON.stringify({
				event: "relink_orphan_registry_acts_updated",
				...link,
				rowCount: result.rowCount ?? 0,
			})
		)
	}

	console.log(
		JSON.stringify({
			event: "relink_orphan_registry_acts_done",
			updated,
		})
	)
	await pool.end()
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
