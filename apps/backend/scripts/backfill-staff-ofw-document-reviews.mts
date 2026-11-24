/**
 * Backfill approved document_review_requests for staff OFW free consultations that
 * were created as appointments only (no linked review → missing from Document Reviews).
 *
 * Usage (from apps/backend, with DATABASE_URL set — e.g. packages/db/.env staging URL):
 *   DRY_RUN=1 node --import tsx scripts/backfill-staff-ofw-document-reviews.mts
 *   node --import tsx scripts/backfill-staff-ofw-document-reviews.mts
 *
 * Optional: APPOINTMENT_IDS=id1,id2 to limit to specific appointments.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })
config({ path: resolve(__dirname, "../../../packages/db/.env") })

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
		id: string
		client_user_id: string
		enp_user_id: string
		scheduled_at: Date
		duration_minutes: number
		description: string | null
		client_phone_e164: string | null
	}>(
		`
		SELECT
			a.id,
			a.client_user_id,
			a.enp_user_id,
			a.scheduled_at,
			a.duration_minutes,
			a.description,
			cp.phone_e164 AS client_phone_e164
		FROM appointments a
		LEFT JOIN client_profiles cp ON cp.user_id = a.client_user_id
		WHERE a.booking_source = 'sales_ofw_international'
			AND a.appointment_purpose = 'consultation'
			AND a.booking_payment_method = 'waived'
			AND NOT EXISTS (
				SELECT 1
				FROM document_review_requests d
				WHERE d.approved_appointment_id = a.id
					OR d.quote_appointment_id = a.id
			)
			${filterSql}
		ORDER BY a.scheduled_at ASC
		`,
		params
	)

	console.log(
		`${dryRun ? "[dry-run] " : ""}Found ${rows.length} staff OFW appointment(s) missing a document review`
	)

	let inserted = 0
	for (const row of rows) {
		const slotIso = new Date(row.scheduled_at).toISOString()
		const note = (row.description ?? "").trim() || "Staff OFW / International free consultation"
		console.log(`- ${row.id} client=${row.client_user_id} enp=${row.enp_user_id} at ${slotIso}`)

		if (dryRun) continue

		await pool.query(
			`
			INSERT INTO document_review_requests (
				client_user_id,
				client_phone_e164,
				enp_user_id,
				direct_enp_user_id,
				workspace_sub_org_id,
				title,
				note,
				session_mode,
				appointment_purpose,
				status,
				approved_path,
				approved_appointment_id,
				quote_appointment_id,
				quote_payment_channel,
				quote_fee_php,
				quote_fee_remarks,
				quote_vat_applied,
				quote_duration_minutes,
				quote_scheduled_at,
				proposed_slots,
				quote_proposed_slots,
				quote_sent_at,
				quote_client_time_decision,
				legal_specializations,
				client_disclaimer_accepted_at,
				lawyer_acknowledgment_accepted_at,
				client_accepted_enp_at,
				initiated_by,
				expected_session_signer_count,
				session_signer_roles,
				responded_at,
				created_at,
				updated_at
			) VALUES (
				$1, $2, $3, $3, NULL,
				'OFW / International consultation',
				$4,
				'remote',
				'consultation',
				'approved',
				'meeting',
				$5, $5,
				'waived',
				0,
				'Staff OFW / International free consultation',
				false,
				$6,
				$7,
				$8::jsonb,
				$8::jsonb,
				NOW(),
				'accept_client_time',
				'[]'::jsonb,
				NOW(),
				NOW(),
				NOW(),
				'client',
				2,
				'["enp","principal"]'::jsonb,
				NOW(),
				NOW(),
				NOW()
			)
			`,
			[
				row.client_user_id,
				row.client_phone_e164,
				row.enp_user_id,
				note,
				row.id,
				row.duration_minutes,
				row.scheduled_at,
				JSON.stringify([slotIso]),
			]
		)
		inserted += 1
	}

	console.log(`${dryRun ? "[dry-run] Would insert" : "Inserted"} ${dryRun ? rows.length : inserted} review(s)`)
	await pool.end()
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
