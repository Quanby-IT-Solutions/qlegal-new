/**
 * Report (and optionally zero) Qredit wallets for users who are not ENP-portal eligible.
 *
 * ENP portal eligible = enp_profiles row with approved commission certificate OR courseCompletedAt set.
 * Incomplete applicants (enp_profiles, still client role) and pure clients are treated as orphans.
 *
 * Usage (from apps/backend):
 *   export DATABASE_URL='…'
 *   DRY_RUN=1 node --import tsx scripts/cleanup-orphan-client-qredit-wallets.mts
 *   APPLY=1 node --import tsx scripts/cleanup-orphan-client-qredit-wallets.mts
 *
 * APPLY zeros available/bonus/purchased/postpaid_unbilled on orphan wallets and inserts a
 * signup_bonus_forfeit ledger row when a signup_bonus exists and has not already been forfeited.
 * Default is report-only (DRY_RUN).
 */
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })
const dbEnvPath = resolve(__dirname, "../../../packages/db/.env")
if (existsSync(dbEnvPath)) config({ path: dbEnvPath, override: false })

const apply = process.env.APPLY === "1" || process.env.APPLY === "true"
const dryRun = !apply

const ORPHAN_SQL = `
SELECT
  w.user_id,
  w.workspace_sub_org_id,
  w.available_tokens,
  w.bonus_tokens,
  w.purchased_tokens,
  w.token_debt,
  w.postpaid_unbilled_tokens,
  u.email,
  u.name,
  ep.user_id IS NOT NULL AS has_enp_profile,
  ep.course_completed_at,
  ep.commission_certificate_status
FROM client_token_wallets w
JOIN users u ON u.id = w.user_id
LEFT JOIN enp_profiles ep ON ep.user_id = w.user_id
WHERE ep.user_id IS NULL
   OR (
     ep.commission_certificate_status IS DISTINCT FROM 'approved'
     AND ep.course_completed_at IS NULL
   )
ORDER BY w.available_tokens DESC, u.email
`

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows } = await pool.query<{
			user_id: string
			workspace_sub_org_id: string
			available_tokens: number
			bonus_tokens: number
			purchased_tokens: number
			token_debt: number
			postpaid_unbilled_tokens: number
			email: string
			name: string | null
			has_enp_profile: boolean
			course_completed_at: Date | null
			commission_certificate_status: string | null
		}>(ORPHAN_SQL)

		console.log(
			`Found ${rows.length} orphan Qredit wallet(s) (not ENP-portal eligible). Mode: ${dryRun ? "DRY_RUN" : "APPLY"}`
		)
		for (const row of rows) {
			console.log(
				JSON.stringify({
					email: row.email,
					name: row.name,
					userId: row.user_id,
					workspaceSubOrgId: row.workspace_sub_org_id,
					availableTokens: row.available_tokens,
					bonusTokens: row.bonus_tokens,
					purchasedTokens: row.purchased_tokens,
					tokenDebt: row.token_debt,
					postpaidUnbilled: row.postpaid_unbilled_tokens,
					hasEnpProfile: row.has_enp_profile,
					courseCompletedAt: row.course_completed_at,
					commissionCertificateStatus: row.commission_certificate_status,
				})
			)
		}

		if (dryRun || rows.length === 0) {
			if (dryRun) console.log("Set APPLY=1 to zero orphan wallet balances.")
			return
		}

		const client = await pool.connect()
		try {
			await client.query("BEGIN")
			for (const row of rows) {
				const now = new Date()
				const forfeit = Math.max(
					0,
					Math.min(3, Number(row.bonus_tokens) || 0, Number(row.available_tokens) || 0)
				)
				await client.query(
					`UPDATE client_token_wallets
           SET available_tokens = 0,
               bonus_tokens = 0,
               purchased_tokens = 0,
               postpaid_unbilled_tokens = 0,
               updated_at = $3
           WHERE user_id = $1 AND workspace_sub_org_id = $2`,
					[row.user_id, row.workspace_sub_org_id, now]
				)

				const { rows: bonusRows } = await client.query<{ id: string }>(
					`SELECT id FROM client_token_ledger
           WHERE user_id = $1 AND entry_type = 'signup_bonus' LIMIT 1`,
					[row.user_id]
				)
				const { rows: forfeitRows } = await client.query<{ id: string }>(
					`SELECT id FROM client_token_ledger
           WHERE user_id = $1 AND entry_type = 'signup_bonus_forfeit' LIMIT 1`,
					[row.user_id]
				)
				if (bonusRows[0] && !forfeitRows[0]) {
					await client.query(
						`INSERT INTO client_token_ledger (
              user_id, workspace_sub_org_id, amount_tokens, balance_after_tokens,
              entry_type, metadata, created_at
            ) VALUES ($1, $2, $3, 0, 'signup_bonus_forfeit', $4::jsonb, $5)`,
						[
							row.user_id,
							row.workspace_sub_org_id,
							-forfeit,
							JSON.stringify({
								reason: "orphan_client_wallet_cleanup",
								tokens: forfeit,
								bonusTokensUsed: forfeit,
							}),
							now,
						]
					)
				}
			}
			await client.query("COMMIT")
			console.log(`Zeroed ${rows.length} orphan wallet(s).`)
		} catch (e) {
			await client.query("ROLLBACK")
			throw e
		} finally {
			client.release()
		}
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exitCode = 1
})
