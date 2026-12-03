/**
 * RON-191: repair the two staging CTC repro rows left inconsistent during confirm-payment testing.
 *
 * Targets ONLY:
 *   CTC-20261203-TWXENH
 *   CTC-20261203-GVUVAT
 *
 * Staging only. Refuses production URLs and any other CTC reference.
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 DATABASE_URL='…staging…' node --import tsx scripts/repair-ctc-twxenh-gvuvat.mts
 *   APPLY=1 DATABASE_URL='…staging…' node --import tsx scripts/repair-ctc-twxenh-gvuvat.mts
 *
 * Default is dry-run (preview only). APPLY=1 writes after you have reviewed the preview.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const ALLOWED_REFS = ["CTC-20261203-TWXENH", "CTC-20261203-GVUVAT"] as const

const dryRun = !(process.env.APPLY === "1" || process.env.APPLY === "true")
const explicitDryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

function assertStagingDatabaseUrl(databaseUrl: string): void {
	const lower = databaseUrl.toLowerCase()
	const looksProd =
		lower.includes("prod") ||
		lower.includes("production") ||
		/(^|[^\w])prd([^\w]|$)/.test(lower)
	const looksStaging =
		lower.includes("stag") ||
		lower.includes("staging") ||
		lower.includes("stg") ||
		lower.includes("localhost") ||
		lower.includes("127.0.0.1")
	if (looksProd && !looksStaging) {
		throw new Error(
			"Refusing to run: DATABASE_URL looks like production. This script is staging-only."
		)
	}
	if (!looksStaging && process.env.ALLOW_NON_STAGING_CTC_REPAIR !== "1") {
		throw new Error(
			"Refusing to run: DATABASE_URL does not look like staging. Set ALLOW_NON_STAGING_CTC_REPAIR=1 only for a known staging URL that lacks 'stg'/'staging' in the string."
		)
	}
}

type IntentRow = {
	id: string
	provider: string
	status: string
	amount: string | number
	purpose: string | null
	paid_at: Date | null
	created_at: Date
	updated_at: Date
	ref: string | null
	confirmed_by: string | null
}

type ReviewRow = {
	id: string
	ctc_reference_no: string
	ctc_stage: string | null
	status: string
	quote_appointment_id: string | null
	apt_status: string | null
	apt_channel: string | null
	booking_payment_method: string | null
	updated_at: Date
}

type ProposedRepair = {
	reference: string
	action: "noop" | "revert_premature_paid_ready" | "document_only"
	reason: string
	current: Record<string, unknown>
	proposed: Record<string, unknown>
}

function proposeRepair(row: ReviewRow, intents: IntentRow[]): ProposedRepair {
	const openExternal = intents.find(
		i =>
			i.provider === "external" &&
			(i.status === "pending" || i.status === "processing") &&
			i.purpose === "meeting_session"
	)
	const succeededConfirmed = intents.find(
		i =>
			i.status === "succeeded" &&
			i.purpose === "meeting_session" &&
			(i.provider !== "external" || Boolean(i.confirmed_by))
	)

	const current = {
		ctc_stage: row.ctc_stage,
		review_status: row.status,
		quote_appointment_id: row.quote_appointment_id,
		apt_status: row.apt_status,
		apt_channel: row.apt_channel,
		booking_payment_method: row.booking_payment_method,
		intents: intents.map(i => ({
			id: i.id,
			provider: i.provider,
			status: i.status,
			amount: i.amount,
			ref: i.ref,
			confirmed_by: i.confirmed_by,
		})),
	}

	// Post-fix invariant: paid_ready only after ENP confirm / AltPayNet settle.
	if (row.ctc_stage === "paid_ready" && openExternal && !succeededConfirmed) {
		return {
			reference: row.ctc_reference_no,
			action: "revert_premature_paid_ready",
			reason:
				"Stage is paid_ready while an external proof intent is still open and no succeeded confirmed intent exists. Revert to approved_awaiting_payment so the ENP can Confirm payment.",
			current,
			proposed: {
				ctc_stage: "approved_awaiting_payment",
				review_status: row.status,
				apt_status: row.apt_status === "confirmed" ? "quote_sent" : row.apt_status,
				booking_payment_method: null,
				note: "External proof intent left as-is (processing) for Confirm payment.",
			},
		}
	}

	if (row.ctc_stage === "paid_ready" && succeededConfirmed) {
		return {
			reference: row.ctc_reference_no,
			action: "noop",
			reason:
				"paid_ready with a succeeded confirmed/settled intent — already consistent with post-fix invariants. Certify remains a separate step.",
			current,
			proposed: current,
		}
	}

	if (row.ctc_stage === "approved_awaiting_payment" && openExternal) {
		return {
			reference: row.ctc_reference_no,
			action: "noop",
			reason: "Awaiting ENP confirmation of open proof — no repair needed.",
			current,
			proposed: current,
		}
	}

	return {
		reference: row.ctc_reference_no,
		action: "document_only",
		reason:
			"State does not match a known auto-repair pattern. Review intents manually; script will not write.",
		current,
		proposed: current,
	}
}

async function main(): Promise<void> {
	if (explicitDryRun && (process.env.APPLY === "1" || process.env.APPLY === "true")) {
		throw new Error("Set either DRY_RUN=1 or APPLY=1, not both")
	}

	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	assertStagingDatabaseUrl(databaseUrl)

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
			? undefined
			: { rejectUnauthorized: false },
	})

	try {
		const { rows } = await pool.query<ReviewRow>(
			`
			SELECT
				d.id,
				d.ctc_reference_no,
				d.ctc_stage,
				d.status,
				d.quote_appointment_id,
				a.status AS apt_status,
				a.quote_payment_channel AS apt_channel,
				a.booking_payment_method,
				d.updated_at
			FROM document_review_requests d
			LEFT JOIN appointments a ON a.id = d.quote_appointment_id
			WHERE d.ctc_reference_no = ANY($1::text[])
			ORDER BY d.ctc_reference_no
			`,
			[ALLOWED_REFS]
		)

		const found = new Set(rows.map(r => r.ctc_reference_no))
		for (const ref of ALLOWED_REFS) {
			if (!found.has(ref)) {
				console.warn(JSON.stringify({ event: "ctc_repair_missing_row", reference: ref }))
			}
		}

		const proposals: ProposedRepair[] = []
		for (const row of rows) {
			if (!ALLOWED_REFS.includes(row.ctc_reference_no as (typeof ALLOWED_REFS)[number])) {
				throw new Error(`Refusing unexpected reference: ${row.ctc_reference_no}`)
			}
			let intents: IntentRow[] = []
			if (row.quote_appointment_id) {
				const intentResult = await pool.query<IntentRow>(
					`
					SELECT
						id,
						provider,
						status,
						amount,
						purpose,
						paid_at,
						created_at,
						updated_at,
						metadata->>'referenceNo' AS ref,
						metadata->>'confirmedByUserId' AS confirmed_by
					FROM payment_intents
					WHERE appointment_id = $1
					ORDER BY created_at
					`,
					[row.quote_appointment_id]
				)
				intents = intentResult.rows
			}
			proposals.push(proposeRepair(row, intents))
		}

		console.log(
			JSON.stringify(
				{
					event: "ctc_repair_preview",
					dryRun,
					allowedRefs: ALLOWED_REFS,
					proposals,
				},
				null,
				2
			)
		)

		if (dryRun) {
			console.log(
				JSON.stringify({
					event: "ctc_repair_dry_run_exit",
					message: "No writes. Re-run with APPLY=1 after reviewing the preview.",
				})
			)
			return
		}

		for (const proposal of proposals) {
			if (proposal.action !== "revert_premature_paid_ready") {
				console.log(
					JSON.stringify({
						event: "ctc_repair_skip",
						reference: proposal.reference,
						action: proposal.action,
						reason: proposal.reason,
					})
				)
				continue
			}

			const row = rows.find(r => r.ctc_reference_no === proposal.reference)
			if (!row) continue

			await pool.query("BEGIN")
			try {
				await pool.query(
					`
					UPDATE document_review_requests
					SET ctc_stage = 'approved_awaiting_payment', updated_at = NOW()
					WHERE id = $1
					  AND ctc_reference_no = $2
					  AND ctc_stage = 'paid_ready'
					`,
					[row.id, row.ctc_reference_no]
				)
				if (row.quote_appointment_id && row.apt_status === "confirmed") {
					await pool.query(
						`
						UPDATE appointments
						SET status = 'quote_sent',
						    booking_payment_method = NULL,
						    confirmed_at = NULL,
						    updated_at = NOW()
						WHERE id = $1
						  AND status = 'confirmed'
						`,
						[row.quote_appointment_id]
					)
				}
				await pool.query("COMMIT")
				console.log(
					JSON.stringify({
						event: "ctc_repair_applied",
						reference: proposal.reference,
						action: proposal.action,
					})
				)
			} catch (error) {
				await pool.query("ROLLBACK")
				throw error
			}
		}
	} finally {
		await pool.end()
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
