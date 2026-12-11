/**
 * Ops (qsign-prod): move all misplaced free (bonus) Qredits onto each ENP's
 * shared personal pool (enp_profiles.sub_org_id), then restore Ramos to 82 if wiped.
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' DRY_RUN=1 node --import tsx scripts/migrate-free-qredits-to-enp-personal-pool.mts
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/migrate-free-qredits-to-enp-personal-pool.mts
 */
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool, type PoolClient } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })
const dbEnvPath = resolve(__dirname, "../../../packages/db/.env")
if (existsSync(dbEnvPath)) config({ path: dbEnvPath, override: false })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const expectedProjectRef = "dolmsdzbzysewsrimbby"
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()
const MIGRATION_KIND = "free_qredits_pool_migration"

const RAMOS_EMAIL = "atty.tris_ramos@jtramoslegal.com"
const RAMOS_PERSONAL_SUB_ORG_ID = "a00750e7-ccfa-40c5-bd9a-f8e3c20be39f"
const RAMOS_TARGET_BONUS = 82

type MisplacedRow = {
	user_id: string
	email: string | null
	name: string | null
	canonical_sub_org_id: string
	source_sub_org_id: string
	source_bonus: number
	canonical_bonus: number
	source_purchased: number
	canonical_purchased: number
}

async function recomputeAvailable(
	client: PoolClient,
	userId: string,
	personalSubOrgId: string,
	sharedBonus: number
): Promise<void> {
	await client.query(
		`UPDATE client_token_wallets
		 SET available_tokens = purchased_tokens + $3,
		     bonus_tokens = CASE
		       WHEN workspace_sub_org_id = $2 THEN $3
		       ELSE 0
		     END,
		     updated_at = NOW()
		 WHERE user_id = $1`,
		[userId, personalSubOrgId, sharedBonus]
	)
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	if (projectRef !== expectedProjectRef) {
		throw new Error(
			`Refusing to run: expected qsign-prod projectRef ${expectedProjectRef}, got ${projectRef}`
		)
	}

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows: misplaced } = await pool.query<MisplacedRow>(
			`SELECT
				w.user_id,
				u.email,
				u.name,
				ep.sub_org_id AS canonical_sub_org_id,
				w.workspace_sub_org_id AS source_sub_org_id,
				w.bonus_tokens AS source_bonus,
				COALESCE(cw.bonus_tokens, 0) AS canonical_bonus,
				w.purchased_tokens AS source_purchased,
				COALESCE(cw.purchased_tokens, 0) AS canonical_purchased
			 FROM client_token_wallets w
			 INNER JOIN enp_profiles ep ON ep.user_id = w.user_id
			 INNER JOIN sub_orgs so ON so.id = ep.sub_org_id
			 LEFT JOIN users u ON u.id = w.user_id
			 LEFT JOIN client_token_wallets cw
			   ON cw.user_id = w.user_id AND cw.workspace_sub_org_id = ep.sub_org_id
			 WHERE w.bonus_tokens > 0
			   AND w.workspace_sub_org_id <> ep.sub_org_id
			   AND so.kind = 'personal'
			   AND so.deleted_at IS NULL
			 ORDER BY u.email, w.bonus_tokens DESC`
		)

		const { rows: ramosRows } = await pool.query<{
			user_id: string
			email: string
			canonical_bonus: number
			enp_sub_org_id: string
		}>(
			`SELECT
				u.id AS user_id,
				u.email,
				ep.sub_org_id AS enp_sub_org_id,
				COALESCE(w.bonus_tokens, 0) AS canonical_bonus
			 FROM users u
			 INNER JOIN enp_profiles ep ON ep.user_id = u.id
			 LEFT JOIN client_token_wallets w
			   ON w.user_id = u.id AND w.workspace_sub_org_id = ep.sub_org_id
			 WHERE lower(u.email) = lower($1)
			 LIMIT 1`,
			[RAMOS_EMAIL]
		)
		const ramos = ramosRows[0]
		if (!ramos) throw new Error(`Ramos not found: ${RAMOS_EMAIL}`)
		if (ramos.enp_sub_org_id !== RAMOS_PERSONAL_SUB_ORG_ID) {
			throw new Error(
				`Ramos personal pool mismatch: expected ${RAMOS_PERSONAL_SUB_ORG_ID}, got ${ramos.enp_sub_org_id}`
			)
		}
		const ramosRestoreNeeded = Math.max(0, RAMOS_TARGET_BONUS - Number(ramos.canonical_bonus))

		console.log(
			JSON.stringify(
				{
					event: "migrate_free_qredits_plan",
					dryRun,
					projectRef,
					misplacedCount: misplaced.length,
					misplaced: misplaced.map(r => ({
						email: r.email,
						name: r.name,
						userId: r.user_id,
						sourceSubOrgId: r.source_sub_org_id,
						canonicalSubOrgId: r.canonical_sub_org_id,
						moveBonus: Number(r.source_bonus),
						canonicalBonusBefore: Number(r.canonical_bonus),
						canonicalBonusAfter: Number(r.canonical_bonus) + Number(r.source_bonus),
					})),
					ramos: {
						email: ramos.email,
						userId: ramos.user_id,
						personalSubOrgId: ramos.enp_sub_org_id,
						canonicalBonusBefore: Number(ramos.canonical_bonus),
						restoreTokens: ramosRestoreNeeded,
						canonicalBonusAfterExpected:
							Number(ramos.canonical_bonus) + ramosRestoreNeeded,
					},
				},
				null,
				2
			)
		)

		if (dryRun) return

		const client = await pool.connect()
		const applied: Array<Record<string, unknown>> = []
		try {
			await client.query("BEGIN")

			for (const row of misplaced) {
				const moveBonus = Math.floor(Number(row.source_bonus))
				if (moveBonus <= 0) continue

				await client.query(
					`INSERT INTO client_token_wallets (
						user_id, workspace_sub_org_id, available_tokens, token_debt,
						bonus_tokens, purchased_tokens, created_at, updated_at
					) VALUES ($1, $2, 0, 0, 0, 0, NOW(), NOW())
					ON CONFLICT (user_id, workspace_sub_org_id) DO NOTHING`,
					[row.user_id, row.canonical_sub_org_id]
				)

				const { rows: locked } = await client.query<{
					source_bonus: number
					canonical_bonus: number
					canonical_purchased: number
				}>(
					`SELECT
						(SELECT bonus_tokens FROM client_token_wallets
						 WHERE user_id = $1 AND workspace_sub_org_id = $2 FOR UPDATE) AS source_bonus,
						(SELECT bonus_tokens FROM client_token_wallets
						 WHERE user_id = $1 AND workspace_sub_org_id = $3 FOR UPDATE) AS canonical_bonus,
						(SELECT purchased_tokens FROM client_token_wallets
						 WHERE user_id = $1 AND workspace_sub_org_id = $3) AS canonical_purchased`,
					[row.user_id, row.source_sub_org_id, row.canonical_sub_org_id]
				)
				const srcBonus = Math.floor(Number(locked[0]?.source_bonus ?? 0))
				const canBonus = Math.floor(Number(locked[0]?.canonical_bonus ?? 0))
				if (srcBonus <= 0) continue

				const nextCanonicalBonus = canBonus + srcBonus

				// Zero source bonus (keep purchased on source wallet).
				await client.query(
					`UPDATE client_token_wallets
					 SET bonus_tokens = 0, updated_at = NOW()
					 WHERE user_id = $1 AND workspace_sub_org_id = $2`,
					[row.user_id, row.source_sub_org_id]
				)

				await recomputeAvailable(
					client,
					row.user_id,
					row.canonical_sub_org_id,
					nextCanonicalBonus
				)

				const balanceAfter =
					Math.floor(Number(locked[0]?.canonical_purchased ?? 0)) + nextCanonicalBonus

				const { rows: ledgerOut } = await client.query<{ id: string }>(
					`INSERT INTO client_token_ledger (
						user_id, workspace_sub_org_id, amount_tokens, balance_after_tokens,
						entry_type, metadata, created_at
					) VALUES ($1, $2, $3, $4, 'admin_grant', $5::jsonb, NOW())
					RETURNING id`,
					[
						row.user_id,
						row.source_sub_org_id,
						-srcBonus,
						0,
						JSON.stringify({
							kind: MIGRATION_KIND,
							direction: "debit_misplaced",
							canonicalSubOrgId: row.canonical_sub_org_id,
							adminActorId: actorUserId,
						}),
					]
				)
				const { rows: ledgerIn } = await client.query<{ id: string }>(
					`INSERT INTO client_token_ledger (
						user_id, workspace_sub_org_id, amount_tokens, balance_after_tokens,
						entry_type, metadata, created_at
					) VALUES ($1, $2, $3, $4, 'admin_grant', $5::jsonb, NOW())
					RETURNING id`,
					[
						row.user_id,
						row.canonical_sub_org_id,
						srcBonus,
						balanceAfter,
						JSON.stringify({
							kind: MIGRATION_KIND,
							direction: "credit_canonical",
							sourceSubOrgId: row.source_sub_org_id,
							adminActorId: actorUserId,
						}),
					]
				)

				applied.push({
					type: "migrate",
					email: row.email,
					userId: row.user_id,
					moved: srcBonus,
					sourceSubOrgId: row.source_sub_org_id,
					canonicalSubOrgId: row.canonical_sub_org_id,
					ledgerDebitId: ledgerOut[0]?.id,
					ledgerCreditId: ledgerIn[0]?.id,
					canonicalBonusAfter: nextCanonicalBonus,
				})
			}

			// Ramos restore (wiped balance — not present on a misplaced wallet).
			const { rows: ramosLocked } = await client.query<{
				bonus_tokens: number
				purchased_tokens: number
			}>(
				`SELECT bonus_tokens, purchased_tokens
				 FROM client_token_wallets
				 WHERE user_id = $1 AND workspace_sub_org_id = $2
				 FOR UPDATE`,
				[ramos.user_id, RAMOS_PERSONAL_SUB_ORG_ID]
			)
			let ramosBonus = Math.floor(Number(ramosLocked[0]?.bonus_tokens ?? 0))
			if (!ramosLocked[0]) {
				await client.query(
					`INSERT INTO client_token_wallets (
						user_id, workspace_sub_org_id, available_tokens, token_debt,
						bonus_tokens, purchased_tokens, created_at, updated_at
					) VALUES ($1, $2, 0, 0, 0, 0, NOW(), NOW())
					ON CONFLICT (user_id, workspace_sub_org_id) DO NOTHING`,
					[ramos.user_id, RAMOS_PERSONAL_SUB_ORG_ID]
				)
				ramosBonus = 0
			}
			const restore = Math.max(0, RAMOS_TARGET_BONUS - ramosBonus)
			if (restore > 0) {
				const nextBonus = ramosBonus + restore
				await recomputeAvailable(
					client,
					ramos.user_id,
					RAMOS_PERSONAL_SUB_ORG_ID,
					nextBonus
				)
				const purchased = Math.floor(Number(ramosLocked[0]?.purchased_tokens ?? 0))
				const { rows: ledgerRows } = await client.query<{ id: string }>(
					`INSERT INTO client_token_ledger (
						user_id, workspace_sub_org_id, amount_tokens, balance_after_tokens,
						entry_type, metadata, created_at
					) VALUES ($1, $2, $3, $4, 'admin_grant', $5::jsonb, NOW())
					RETURNING id`,
					[
						ramos.user_id,
						RAMOS_PERSONAL_SUB_ORG_ID,
						restore,
						purchased + nextBonus,
						JSON.stringify({
							kind: MIGRATION_KIND,
							direction: "ramos_restore",
							targetBonus: RAMOS_TARGET_BONUS,
							adminActorId: actorUserId,
							reason:
								"Restore remaining free Qredits wiped by Billeroo sync (100 grant minus Oct/Nov covers)",
						}),
					]
				)
				await client.query(
					`INSERT INTO audit_events (
						actor_user_id, sub_org_id, event_type, target_table, target_id, payload, occurred_at
					) VALUES ($1, NULL, 'admin_free_qredit_grant', 'client_token_ledger', $2, $3::jsonb, NOW())`,
					[
						actorUserId,
						ledgerRows[0]!.id,
						JSON.stringify({
							enpUserId: ramos.user_id,
							tokens: restore,
							kind: MIGRATION_KIND,
							direction: "ramos_restore",
							workspaceSubOrgId: RAMOS_PERSONAL_SUB_ORG_ID,
						}),
					]
				)
				applied.push({
					type: "ramos_restore",
					email: ramos.email,
					userId: ramos.user_id,
					restored: restore,
					canonicalBonusAfter: nextBonus,
					ledgerEntryId: ledgerRows[0]?.id,
				})
			}

			await client.query("COMMIT")
		} catch (error) {
			await client.query("ROLLBACK")
			throw error
		} finally {
			client.release()
		}

		const { rows: leftover } = await pool.query<{
			email: string | null
			workspace_sub_org_id: string
			bonus_tokens: number
			canonical_sub_org_id: string
		}>(
			`SELECT u.email, w.workspace_sub_org_id, w.bonus_tokens, ep.sub_org_id AS canonical_sub_org_id
			 FROM client_token_wallets w
			 INNER JOIN enp_profiles ep ON ep.user_id = w.user_id
			 LEFT JOIN users u ON u.id = w.user_id
			 WHERE w.bonus_tokens > 0 AND w.workspace_sub_org_id <> ep.sub_org_id`
		)

		const { rows: ramosAfter } = await pool.query<{ bonus_tokens: number }>(
			`SELECT bonus_tokens FROM client_token_wallets
			 WHERE user_id = $1 AND workspace_sub_org_id = $2`,
			[ramos.user_id, RAMOS_PERSONAL_SUB_ORG_ID]
		)

		const { rows: allBonus } = await pool.query<{
			email: string | null
			workspace_sub_org_id: string
			bonus_tokens: number
			canonical_sub_org_id: string
			on_canonical: boolean
		}>(
			`SELECT
				u.email,
				w.workspace_sub_org_id,
				w.bonus_tokens,
				ep.sub_org_id AS canonical_sub_org_id,
				(w.workspace_sub_org_id = ep.sub_org_id) AS on_canonical
			 FROM client_token_wallets w
			 INNER JOIN enp_profiles ep ON ep.user_id = w.user_id
			 LEFT JOIN users u ON u.id = w.user_id
			 WHERE w.bonus_tokens > 0
			 ORDER BY w.bonus_tokens DESC`
		)

		console.log(
			JSON.stringify(
				{
					event: "migrate_free_qredits_applied",
					applied,
					leftoverMisplaced: leftover,
					ramosBonusAfter: Number(ramosAfter[0]?.bonus_tokens ?? 0),
					allBonusWallets: allBonus,
				},
				null,
				2
			)
		)

		if (leftover.length > 0) {
			throw new Error(
				`Migration incomplete: ${leftover.length} wallet(s) still have bonus off enp personal`
			)
		}
		if (Number(ramosAfter[0]?.bonus_tokens ?? 0) !== RAMOS_TARGET_BONUS) {
			throw new Error(
				`Ramos restore incomplete: expected ${RAMOS_TARGET_BONUS}, got ${ramosAfter[0]?.bonus_tokens}`
			)
		}
	} finally {
		await pool.end()
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
