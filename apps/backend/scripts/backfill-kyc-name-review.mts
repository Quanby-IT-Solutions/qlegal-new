/**
 * Ask users who finished KYC before name confirmation to confirm the name already
 * on their profile. Does not change identity status or HyperVerge transactions.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-kyc-name-review.mts
 *   APPLY=1 node --import tsx scripts/backfill-kyc-name-review.mts
 *
 * Dry run is the default. APPLY=1 writes kyc_name_review_required = true.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

/** When the name-confirmation columns were added (2026-10-25 17:00 +08). */
const FEATURE_AT = "2026-10-25 17:00:00+08"
const SAMPLE_LIMIT = 20

const apply = process.env.APPLY === "1" || process.env.APPLY === "true"

type Candidate = {
	email: string
	name: string
}

const cohortFrom = `
	FROM users u
	LEFT JOIN enp_profiles ep
		ON ep.user_id = u.id AND ep.identity_status = 'verified'
	LEFT JOIN client_profiles cp
		ON cp.user_id = u.id AND cp.identity_status = 'verified'
	LEFT JOIN (
		SELECT user_id, MIN(created_at) AS first_success_at
		FROM hyperverge_transactions
		WHERE status = 'success' AND deleted_at IS NULL
		GROUP BY user_id
	) fs ON fs.user_id = u.id
	WHERE u.deleted_at IS NULL
		AND u.kyc_bypass = false
		AND u.kyc_name_review_required = false
		AND (ep.user_id IS NOT NULL OR cp.user_id IS NOT NULL)
		AND (
			(
				fs.first_success_at IS NOT NULL
				AND fs.first_success_at < TIMESTAMPTZ '${FEATURE_AT}'
			)
			OR (
				fs.first_success_at IS NULL
				AND (
					(ep.identity_verified_at IS NOT NULL AND ep.identity_verified_at < TIMESTAMPTZ '${FEATURE_AT}')
					OR (cp.identity_verified_at IS NOT NULL AND cp.identity_verified_at < TIMESTAMPTZ '${FEATURE_AT}')
				)
			)
		)
`

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL is not set")

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows } = await pool.query<Candidate>(
			`SELECT u.email, u.name ${cohortFrom} ORDER BY u.email`
		)
		console.log(
			`${apply ? "Applying" : "Dry run"}: ${rows.length} verified user(s) from before ${FEATURE_AT}`
		)
		for (const row of rows.slice(0, SAMPLE_LIMIT)) {
			console.log(`  ${row.email} — ${row.name}`)
		}
		if (rows.length > SAMPLE_LIMIT) {
			console.log(`  … ${rows.length - SAMPLE_LIMIT} more`)
		}
		if (!apply) {
			console.log("No rows written. Re-run with APPLY=1 to flag these users.")
			return
		}

		const updated = await pool.query(
			`UPDATE users
			 SET kyc_name_review_required = true,
			     kyc_name_capture_settled = true,
			     updated_at = now()
			 WHERE id IN (SELECT u.id ${cohortFrom})`
		)
		console.log(`Updated ${updated.rowCount ?? 0} user(s). Identity status was not changed.`)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err instanceof Error ? err.message : err)
	process.exit(1)
})
