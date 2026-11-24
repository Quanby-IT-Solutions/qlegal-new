/**
 * One-off: split existing `client_token_wallets.available_tokens` into `bonus_tokens`
 * (signup bonus + admin voucher codes, local only) and `purchased_tokens` (Billeroo-backed).
 * Only touches wallets where both new columns are still 0, so it is safe to re-run.
 * The first Billeroo sync then moves anything not yet approved into "pending approval".
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-qredit-bonus-purchased.mts
 *
 * Dry run:
 *   DRY_RUN=1 node --import tsx scripts/backfill-qredit-bonus-purchased.mts
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

const SPLIT_SQL = `
with bonus as (
	select user_id, workspace_sub_org_id, sum(amount_tokens)::int as bonus
	from client_token_ledger
	where entry_type in ('signup_bonus', 'voucher_redeem')
	group by user_id, workspace_sub_org_id
),
split as (
	select
		w.user_id,
		w.workspace_sub_org_id,
		w.available_tokens,
		least(w.available_tokens, greatest(0, coalesce(b.bonus, 0))) as bonus_tokens
	from client_token_wallets w
	left join bonus b
		on b.user_id = w.user_id and b.workspace_sub_org_id = w.workspace_sub_org_id
	where w.bonus_tokens = 0 and w.purchased_tokens = 0 and w.available_tokens > 0
)
`

async function main(): Promise<void> {
	const url = process.env.DATABASE_URL?.trim()
	if (!url) throw new Error("DATABASE_URL is not set")
	const pool = new Pool({ connectionString: url })
	try {
		const preview = await pool.query<{
			user_id: string
			available_tokens: number
			bonus_tokens: number
		}>(`${SPLIT_SQL} select user_id, available_tokens, bonus_tokens from split`)
		console.log(`${preview.rowCount ?? 0} wallet(s) to backfill`)
		for (const row of preview.rows) {
			console.log(
				`  ${row.user_id}: available=${row.available_tokens} bonus=${row.bonus_tokens} purchased=${row.available_tokens - row.bonus_tokens}`
			)
		}
		if (dryRun) {
			console.log("DRY_RUN — no changes written")
			return
		}
		const result = await pool.query(`${SPLIT_SQL}
			update client_token_wallets w
			set bonus_tokens = s.bonus_tokens,
				purchased_tokens = s.available_tokens - s.bonus_tokens,
				updated_at = now()
			from split s
			where w.user_id = s.user_id and w.workspace_sub_org_id = s.workspace_sub_org_id`)
		console.log(`Updated ${result.rowCount ?? 0} wallet(s)`)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
