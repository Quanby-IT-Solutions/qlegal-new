/**
 * Ops: grant free (bonus) Qredits to an ENP's shared personal pool.
 * Mirrors AdminService.grantQreditsToEnp — always credits enp_profiles.sub_org_id
 * (same org loadSharedBonusTokens / spend reads). Never credits a secondary
 * "documents" personal org or firm wallet.
 *
 * Usage (from apps/backend):
 *   export DATABASE_URL='…qsign-prod…'
 *   DRY_RUN=1 node --import tsx scripts/grant-free-qredits-to-enp.mts
 *   node --import tsx scripts/grant-free-qredits-to-enp.mts
 *
 * Optional overrides:
 *   ENP_EMAIL=… TOKENS=1100
 *   WORKSPACE=firm|personal   # metadata note only; credits always go to shared personal pool
 *   REASON='…' ACTOR_USER_ID=dev-user-super-admin
 */
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })
// Prefer packages/db/.env when present (ops often keep prod URLs there).
const dbEnvPath = resolve(__dirname, "../../../packages/db/.env")
if (existsSync(dbEnvPath)) config({ path: dbEnvPath, override: false })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const enpEmail = (process.env.ENP_EMAIL ?? "jocelynmarquezlaranang@gmail.com").trim()
const tokens = Math.floor(Number(process.env.TOKENS ?? "1100"))
/** Metadata only — free Qredits always land on the shared personal pool. */
const workspace = (process.env.WORKSPACE ?? "personal").trim().toLowerCase()
const reason = (
	process.env.REASON ?? "In-person ₱50,000 payment: 1000 pack + 100 free promo"
).trim()
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()
const GRANT_KIND = "free_qredits"

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	if (!Number.isFinite(tokens) || tokens <= 0) {
		throw new Error("TOKENS must be a positive integer")
	}
	if (workspace !== "firm" && workspace !== "personal") {
		throw new Error("WORKSPACE must be firm or personal")
	}
	if (process.env.WORKSPACE_SUB_ORG_ID?.trim()) {
		throw new Error(
			"WORKSPACE_SUB_ORG_ID is no longer supported — free Qredits always credit the ENP shared personal pool (enp_profiles.sub_org_id)"
		)
	}

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows: users } = await pool.query<{
			id: string
			email: string
			name: string | null
		}>(`SELECT id, email, name FROM users WHERE lower(email) = lower($1) LIMIT 1`, [enpEmail])
		const user = users[0]
		if (!user) throw new Error(`User not found for email ${enpEmail}`)

		const { rows: enps } = await pool.query<{ user_id: string }>(
			`SELECT user_id FROM enp_profiles WHERE user_id = $1 LIMIT 1`,
			[user.id]
		)
		if (!enps[0]) throw new Error(`User ${enpEmail} is not a registered ENP`)

		// Same rule as resolvePersonalWorkspaceSubOrgIdTx: enp_profiles.sub_org_id first.
		const { rows: personalRows } = await pool.query<{
			id: string
			name: string | null
			kind: string
			deleted_at: Date | null
		}>(
			`SELECT so.id, so.name, so.kind, so.deleted_at
			 FROM enp_profiles ep
			 INNER JOIN sub_orgs so ON so.id = ep.sub_org_id
			 WHERE ep.user_id = $1
			 LIMIT 1`,
			[user.id]
		)
		const enpOrg = personalRows[0]
		if (!enpOrg || enpOrg.deleted_at || enpOrg.kind !== "personal") {
			throw new Error(
				`ENP ${enpEmail} has no personal shared pool (enp_profiles.sub_org_id must be an active personal sub_org)`
			)
		}
		const workspaceSubOrgId = enpOrg.id
		const workspaceName = enpOrg.name

		if (workspace === "firm") {
			const { rows: firmCheck } = await pool.query<{ firm_sub_org_id: string | null }>(
				`SELECT ep.firm_sub_org_id
				 FROM enp_profiles ep
				 LEFT JOIN sub_orgs firm ON firm.id = ep.firm_sub_org_id
				 WHERE ep.user_id = $1
				   AND (
				     (ep.firm_sub_org_id IS NOT NULL AND firm.kind = 'firm' AND firm.deleted_at IS NULL)
				     OR EXISTS (
				       SELECT 1 FROM sub_orgs so
				       WHERE so.id = ep.sub_org_id AND so.kind = 'firm' AND so.deleted_at IS NULL
				     )
				   )
				 LIMIT 1`,
				[user.id]
			)
			if (!firmCheck[0]) {
				throw new Error(
					`ENP ${enpEmail} has no firm workspace (workspace note only; credits still go to shared free pool)`
				)
			}
		}

		const { rows: wallets } = await pool.query<{
			available_tokens: number
			bonus_tokens: number
			purchased_tokens: number
			token_debt: number
		}>(
			`SELECT available_tokens, bonus_tokens, purchased_tokens, token_debt
			 FROM client_token_wallets
			 WHERE user_id = $1 AND workspace_sub_org_id = $2
			 LIMIT 1`,
			[user.id, workspaceSubOrgId]
		)
		const wallet = wallets[0] ?? {
			available_tokens: 0,
			bonus_tokens: 0,
			purchased_tokens: 0,
			token_debt: 0,
		}

		const { rows: existing } = await pool.query<{ id: string; created_at: Date }>(
			`SELECT id, created_at FROM client_token_ledger
			 WHERE user_id = $1
			   AND workspace_sub_org_id = $2
			   AND entry_type = 'admin_grant'
			   AND metadata->>'kind' = $3
			   AND amount_tokens = $4
			   AND metadata->>'reason' = $5
			 ORDER BY created_at DESC
			 LIMIT 1`,
			[user.id, workspaceSubOrgId, GRANT_KIND, tokens, reason]
		)

		const debtRepaid = Math.min(wallet.token_debt, tokens)
		const creditedToBalance = tokens - debtRepaid
		const availableAfter = wallet.available_tokens + creditedToBalance
		const bonusAfter = wallet.bonus_tokens + creditedToBalance
		const debtAfter = wallet.token_debt - debtRepaid

		const payload = {
			event: "grant_free_qredits_plan",
			dryRun,
			projectRef,
			enpEmail: user.email,
			enpName: user.name,
			enpUserId: user.id,
			workspace,
			workspaceSubOrgId,
			workspaceName,
			sharedPool: true,
			tokens,
			reason,
			actorUserId,
			walletBefore: {
				availableTokens: wallet.available_tokens,
				bonusTokens: wallet.bonus_tokens,
				purchasedTokens: wallet.purchased_tokens,
				tokenDebt: wallet.token_debt,
			},
			walletAfterExpected: {
				availableTokens: availableAfter,
				bonusTokens: bonusAfter,
				tokenDebt: debtAfter,
				debtRepaid,
				creditedToBalance,
			},
			existingMatchingGrantId: existing[0]?.id ?? null,
			existingMatchingGrantAt: existing[0]?.created_at ?? null,
		}
		console.log(JSON.stringify(payload, null, 2))

		if (existing[0]) {
			console.log(
				JSON.stringify({
					event: "grant_free_qredits_already_done",
					ledgerEntryId: existing[0].id,
				})
			)
			return
		}

		if (dryRun) return

		const client = await pool.connect()
		let ledgerEntryId: string
		let finalAvailable: number
		let finalBonus: number
		try {
			await client.query("BEGIN")

			await client.query(
				`INSERT INTO client_token_wallets (
					user_id, workspace_sub_org_id, available_tokens, token_debt,
					bonus_tokens, purchased_tokens, created_at, updated_at
				) VALUES ($1, $2, 0, 0, 0, 0, NOW(), NOW())
				ON CONFLICT (user_id, workspace_sub_org_id) DO NOTHING`,
				[user.id, workspaceSubOrgId]
			)

			const { rows: locked } = await client.query<{
				available_tokens: number
				token_debt: number
				bonus_tokens: number
				purchased_tokens: number
			}>(
				`SELECT available_tokens, token_debt, bonus_tokens, purchased_tokens
				 FROM client_token_wallets
				 WHERE user_id = $1 AND workspace_sub_org_id = $2
				 FOR UPDATE`,
				[user.id, workspaceSubOrgId]
			)
			const before = locked[0]
			if (!before) throw new Error("Wallet row missing after insert")

			const repay = Math.min(before.token_debt, tokens)
			const toBalance = tokens - repay
			const nextDebt = before.token_debt - repay
			const nextBonus = before.bonus_tokens + toBalance

			// Keep bonus only on personal pool; recompute available = purchased + shared bonus
			// across every wallet for this user (same as recomputeAvailableWithSharedBonus).
			await client.query(
				`UPDATE client_token_wallets
				 SET token_debt = CASE
				       WHEN workspace_sub_org_id = $2 THEN $3
				       ELSE token_debt
				     END,
				     bonus_tokens = CASE
				       WHEN workspace_sub_org_id = $2 THEN $4
				       ELSE 0
				     END,
				     available_tokens = purchased_tokens + $4,
				     updated_at = NOW()
				 WHERE user_id = $1`,
				[user.id, workspaceSubOrgId, nextDebt, nextBonus]
			)

			const nextAvailable = before.purchased_tokens + nextBonus

			const { rows: ledgerRows } = await client.query<{ id: string }>(
				`INSERT INTO client_token_ledger (
					user_id, workspace_sub_org_id, amount_tokens, balance_after_tokens,
					entry_type, metadata, created_at
				) VALUES ($1, $2, $3, $4, 'admin_grant', $5::jsonb, NOW())
				RETURNING id`,
				[
					user.id,
					workspaceSubOrgId,
					tokens,
					nextAvailable,
					JSON.stringify({
						kind: GRANT_KIND,
						workspace,
						sharedPool: true,
						adminActorId: actorUserId,
						reason,
						debtRepaid: repay,
						creditedToBalance: toBalance,
					}),
				]
			)
			ledgerEntryId = ledgerRows[0]!.id

			await client.query(
				`INSERT INTO audit_events (
					actor_user_id, sub_org_id, event_type, target_table, target_id, payload, occurred_at
				) VALUES ($1, NULL, 'admin_free_qredit_grant', 'client_token_ledger', $2, $3::jsonb, NOW())`,
				[
					actorUserId,
					ledgerEntryId,
					JSON.stringify({
						enpUserId: user.id,
						tokens,
						reason,
						workspace,
						workspaceSubOrgId,
						kind: GRANT_KIND,
						sharedPool: true,
					}),
				]
			)

			finalAvailable = nextAvailable
			finalBonus = nextBonus
			await client.query("COMMIT")
		} catch (error) {
			await client.query("ROLLBACK")
			throw error
		} finally {
			client.release()
		}

		const verify = await pool.query<{
			available_tokens: number
			bonus_tokens: number
			purchased_tokens: number
			token_debt: number
		}>(
			`SELECT available_tokens, bonus_tokens, purchased_tokens, token_debt
			 FROM client_token_wallets
			 WHERE user_id = $1 AND workspace_sub_org_id = $2`,
			[user.id, workspaceSubOrgId]
		)

		console.log(
			JSON.stringify(
				{
					event: "grant_free_qredits_applied",
					ledgerEntryId,
					wallet: {
						availableTokens: verify.rows[0]?.available_tokens ?? finalAvailable,
						bonusTokens: verify.rows[0]?.bonus_tokens ?? finalBonus,
						purchasedTokens: verify.rows[0]?.purchased_tokens,
						tokenDebt: verify.rows[0]?.token_debt,
					},
				},
				null,
				2
			)
		)
	} finally {
		await pool.end()
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
