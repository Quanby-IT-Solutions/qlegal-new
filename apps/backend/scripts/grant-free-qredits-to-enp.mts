/**
 * One-off / ops: grant free (bonus) Qredits to an ENP firm or personal wallet.
 * Mirrors AdminService.grantQreditsToEnp (wallet + ledger + audit).
 *
 * Usage (from apps/backend):
 *   export DATABASE_URL='…notario-legit…'
 *   DRY_RUN=1 node --import tsx scripts/grant-free-qredits-to-enp.mts
 *   node --import tsx scripts/grant-free-qredits-to-enp.mts
 *
 * Optional overrides:
 *   ENP_EMAIL=… TOKENS=1100 WORKSPACE=firm|personal
 *   WORKSPACE_SUB_ORG_ID=…   # pin exact wallet (overrides firm/personal lookup)
 *   REASON='…' ACTOR_USER_ID=dev-user-super-admin
 */
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool, type PoolClient } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })
// Prefer packages/db/.env when present (ops often keep prod URLs there).
const dbEnvPath = resolve(__dirname, "../../../packages/db/.env")
if (existsSync(dbEnvPath)) config({ path: dbEnvPath, override: false })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const enpEmail = (process.env.ENP_EMAIL ?? "jocelynmarquezlaranang@gmail.com").trim()
const tokens = Math.floor(Number(process.env.TOKENS ?? "1100"))
const workspace = (process.env.WORKSPACE ?? "firm").trim().toLowerCase()
const workspaceSubOrgIdOverride = (process.env.WORKSPACE_SUB_ORG_ID ?? "").trim() || null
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

		let workspaceSubOrgId: string
		let workspaceName: string | null = null
		if (workspaceSubOrgIdOverride) {
			const { rows: pinned } = await pool.query<{
				id: string
				name: string | null
				kind: string
				deleted_at: Date | null
			}>(`SELECT id, name, kind, deleted_at FROM sub_orgs WHERE id = $1 LIMIT 1`, [
				workspaceSubOrgIdOverride,
			])
			const org = pinned[0]
			if (!org || org.deleted_at) {
				throw new Error(`WORKSPACE_SUB_ORG_ID not found or deleted: ${workspaceSubOrgIdOverride}`)
			}
			workspaceSubOrgId = org.id
			workspaceName = org.name
		} else if (workspace === "firm") {
			const { rows: firmRows } = await pool.query<{
				firm_sub_org_id: string | null
				sub_org_id: string
				sub_kind: string
				sub_deleted_at: Date | null
				firm_kind: string | null
				firm_deleted_at: Date | null
				firm_name: string | null
				sub_name: string | null
			}>(
				`SELECT
					ep.firm_sub_org_id,
					ep.sub_org_id,
					so.kind AS sub_kind,
					so.deleted_at AS sub_deleted_at,
					so.name AS sub_name,
					firm.kind AS firm_kind,
					firm.deleted_at AS firm_deleted_at,
					firm.name AS firm_name
				 FROM enp_profiles ep
				 INNER JOIN sub_orgs so ON so.id = ep.sub_org_id
				 LEFT JOIN sub_orgs firm ON firm.id = ep.firm_sub_org_id
				 WHERE ep.user_id = $1
				 LIMIT 1`,
				[user.id]
			)
			const firm = firmRows[0]
			if (!firm) throw new Error("ENP profile join failed")
			if (firm.firm_sub_org_id && firm.firm_kind === "firm" && !firm.firm_deleted_at) {
				workspaceSubOrgId = firm.firm_sub_org_id
				workspaceName = firm.firm_name
			} else if (firm.sub_kind === "firm" && !firm.sub_deleted_at) {
				workspaceSubOrgId = firm.sub_org_id
				workspaceName = firm.sub_name
			} else {
				throw new Error(`ENP ${enpEmail} has no firm workspace to receive free Qredits`)
			}
		} else {
			const { rows: personal } = await pool.query<{ id: string; name: string }>(
				`SELECT so.id, so.name
				 FROM sub_orgs so
				 INNER JOIN enp_profiles ep ON ep.sub_org_id = so.id
				 WHERE ep.user_id = $1 AND so.kind = 'personal' AND so.deleted_at IS NULL
				 LIMIT 1`,
				[user.id]
			)
			if (!personal[0]) {
				// Fallback: any personal sub-org owned by this user
				const { rows: owned } = await pool.query<{ id: string; name: string }>(
					`SELECT id, name FROM sub_orgs
					 WHERE owner_user_id = $1 AND kind = 'personal' AND deleted_at IS NULL
					 LIMIT 1`,
					[user.id]
				)
				if (!owned[0]) throw new Error(`No personal workspace for ${enpEmail}`)
				workspaceSubOrgId = owned[0].id
				workspaceName = owned[0].name
			} else {
				workspaceSubOrgId = personal[0].id
				workspaceName = personal[0].name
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
			}>(
				`SELECT available_tokens, token_debt, bonus_tokens
				 FROM client_token_wallets
				 WHERE user_id = $1 AND workspace_sub_org_id = $2
				 FOR UPDATE`,
				[user.id, workspaceSubOrgId]
			)
			const before = locked[0]
			if (!before) throw new Error("Wallet row missing after insert")

			const repay = Math.min(before.token_debt, tokens)
			const toBalance = tokens - repay
			const nextAvailable = before.available_tokens + toBalance
			const nextDebt = before.token_debt - repay
			const nextBonus = before.bonus_tokens + toBalance

			await client.query(
				`UPDATE client_token_wallets
				 SET available_tokens = $3,
				     token_debt = $4,
				     bonus_tokens = $5,
				     updated_at = NOW()
				 WHERE user_id = $1 AND workspace_sub_org_id = $2`,
				[user.id, workspaceSubOrgId, nextAvailable, nextDebt, nextBonus]
			)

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
