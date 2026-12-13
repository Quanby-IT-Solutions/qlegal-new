/**
 * Cover an issued/overdue postpaid statement by debiting free (bonus) Qredits,
 * then marking the statement paid via PostpaidService.adminMarkStatementPaid.
 *
 * Default target: atty.tris_ramos November 2026 statement on qsign-prod.
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' DRY_RUN=1 node --import tsx scripts/cover-postpaid-with-free-qredits.mts
 *   pnpm exec nest build
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/cover-postpaid-with-free-qredits.mts
 *
 * Optional overrides:
 *   ENP_EMAIL=… STATEMENT_ID=… COVER_TOKENS=7 PERIOD=2026-11 ACTOR_USER_ID=dev-user-super-admin
 */
import "reflect-metadata"

import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool, type PoolClient } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const enpEmail = (process.env.ENP_EMAIL ?? "atty.tris_ramos@jtramoslegal.com").trim()
const statementId =
	(process.env.STATEMENT_ID ?? "ca88016e-5709-4882-88da-a041bb8ba544").trim()
const coverTokens = Math.floor(Number(process.env.COVER_TOKENS ?? "7"))
const periodLabel = (process.env.PERIOD ?? "2026-11").trim()
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()
const COVER_KIND = "free_qredits_statement_cover"

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	if (!Number.isFinite(coverTokens) || coverTokens <= 0) {
		throw new Error("COVER_TOKENS must be a positive integer")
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

		const { rows: statements } = await pool.query<{
			id: string
			user_id: string
			workspace_sub_org_id: string
			status: string
			usage_tokens: number
			amount_php: number
			period_start: Date
			period_end: Date
		}>(
			`SELECT id, user_id, workspace_sub_org_id, status, usage_tokens, amount_php, period_start, period_end
			 FROM postpaid_statements WHERE id = $1 LIMIT 1`,
			[statementId]
		)
		const statement = statements[0]
		if (!statement) throw new Error(`Statement not found: ${statementId}`)
		if (statement.user_id !== user.id) {
			throw new Error(
				`Statement ${statementId} belongs to ${statement.user_id}, not ${user.id} (${enpEmail})`
			)
		}

		const { rows: wallets } = await pool.query<{
			workspace_sub_org_id: string
			available_tokens: number
			bonus_tokens: number
			purchased_tokens: number
		}>(
			`SELECT workspace_sub_org_id, available_tokens, bonus_tokens, purchased_tokens
			 FROM client_token_wallets
			 WHERE user_id = $1 AND workspace_sub_org_id = $2
			 LIMIT 1`,
			[user.id, statement.workspace_sub_org_id]
		)
		const wallet = wallets[0]
		if (!wallet) {
			throw new Error(
				`Wallet missing for user ${user.id} workspace ${statement.workspace_sub_org_id}`
			)
		}

		const { rows: existingCover } = await pool.query<{ id: string }>(
			`SELECT id FROM client_token_ledger
			 WHERE user_id = $1
			   AND entry_type = 'admin_grant'
			   AND metadata->>'kind' = $2
			   AND metadata->>'statementId' = $3
			 LIMIT 1`,
			[user.id, COVER_KIND, statementId]
		)

		const payload = {
			event: "cover_postpaid_with_free_qredits_plan",
			dryRun,
			projectRef,
			enpEmail: user.email,
			enpUserId: user.id,
			statement: {
				id: statement.id,
				status: statement.status,
				usageTokens: statement.usage_tokens,
				amountPhp: statement.amount_php,
				workspaceSubOrgId: statement.workspace_sub_org_id,
				periodStart: statement.period_start,
				periodEnd: statement.period_end,
			},
			wallet: {
				availableTokens: wallet.available_tokens,
				bonusTokens: wallet.bonus_tokens,
				purchasedTokens: wallet.purchased_tokens,
			},
			coverTokens,
			existingCoverLedgerId: existingCover[0]?.id ?? null,
		}
		console.log(JSON.stringify(payload))

		if (existingCover[0]) {
			console.log(
				JSON.stringify({
					event: "cover_postpaid_with_free_qredits_already_done",
					ledgerEntryId: existingCover[0].id,
				})
			)
			return
		}
		if (!["issued", "overdue"].includes(statement.status)) {
			throw new Error(
				`Statement status must be issued/overdue (got ${statement.status}); aborting`
			)
		}
		if (wallet.available_tokens < coverTokens || wallet.bonus_tokens < coverTokens) {
			throw new Error(
				`Insufficient free Qredits: need ${coverTokens} bonus+available, have bonus=${wallet.bonus_tokens} available=${wallet.available_tokens}`
			)
		}
		if (statement.usage_tokens !== coverTokens) {
			console.log(
				JSON.stringify({
					event: "cover_postpaid_with_free_qredits_usage_mismatch_warning",
					statementUsageTokens: statement.usage_tokens,
					coverTokens,
				})
			)
		}

		if (dryRun) return

		const client = await pool.connect()
		let availableAfter: number
		let ledgerEntryId: string
		try {
			await client.query("BEGIN")
			availableAfter = await debitFreeQredits(client, {
				userId: user.id,
				workspaceSubOrgId: statement.workspace_sub_org_id,
				tokens: coverTokens,
			})
			ledgerEntryId = await insertCoverLedger(client, {
				userId: user.id,
				workspaceSubOrgId: statement.workspace_sub_org_id,
				tokens: coverTokens,
				balanceAfter: availableAfter,
				statementId: statement.id,
				actorUserId,
				period: periodLabel,
			})
			await client.query("COMMIT")
		} catch (error) {
			await client.query("ROLLBACK")
			throw error
		} finally {
			client.release()
		}

		console.log(
			JSON.stringify({
				event: "cover_postpaid_with_free_qredits_debited",
				ledgerEntryId,
				availableTokens: availableAfter,
				coverTokens,
			})
		)

		const useDist = existsSync(resolve(__dirname, "../dist/app.module.js"))
		if (!useDist) {
			throw new Error("Build the backend first (pnpm exec nest build) so dist/ is available")
		}

		console.log(JSON.stringify({ event: "cover_postpaid_with_free_qredits_nest_boot" }))
		const { NestFactory } = await import("@nestjs/core")
		const { AppModule } = await import("../dist/app.module.js")
		const { PostpaidService } = await import(
			"../dist/modules/v1/postpaid/postpaid.service.js"
		)

		const app = await NestFactory.createApplicationContext(AppModule, {
			logger: ["error", "warn", "log"],
		})
		try {
			const postpaid = app.get(PostpaidService)
			const note = `Covered by late free Qredit grant (${coverTokens} of bonus); statement ${statementId}`
			const view = await postpaid.adminMarkStatementPaid(statementId, actorUserId, note)
			console.log(
				JSON.stringify({
					event: "cover_postpaid_with_free_qredits_statement_settled",
					statementId,
					status: view.status,
					amountPaidPhp: view.amountPaidPhp,
					usageTokens: view.usageTokens,
				})
			)
		} finally {
			await app.close()
		}

		const verify = await pool.query<{
			available_tokens: number
			bonus_tokens: number
			status: string
			amount_paid_php: number | null
			settled_at: Date | null
		}>(
			`SELECT w.available_tokens, w.bonus_tokens, s.status, s.amount_paid_php, s.settled_at
			 FROM client_token_wallets w
			 CROSS JOIN postpaid_statements s
			 WHERE w.user_id = $1 AND w.workspace_sub_org_id = $2 AND s.id = $3`,
			[user.id, statement.workspace_sub_org_id, statementId]
		)
		console.log(
			JSON.stringify({
				event: "cover_postpaid_with_free_qredits_verified",
				wallet: {
					availableTokens: verify.rows[0]?.available_tokens,
					bonusTokens: verify.rows[0]?.bonus_tokens,
				},
				statement: {
					status: verify.rows[0]?.status,
					amountPaidPhp: verify.rows[0]?.amount_paid_php,
					settledAt: verify.rows[0]?.settled_at,
				},
			})
		)
	} finally {
		await pool.end()
	}
}

async function debitFreeQredits(
	client: PoolClient,
	args: { userId: string; workspaceSubOrgId: string; tokens: number }
): Promise<number> {
	const { rows } = await client.query<{ available_tokens: number; bonus_tokens: number }>(
		`UPDATE client_token_wallets
		 SET available_tokens = available_tokens - $3,
		     bonus_tokens = greatest(bonus_tokens - $3, 0),
		     purchased_tokens = greatest(purchased_tokens - greatest($3 - bonus_tokens, 0), 0),
		     updated_at = NOW()
		 WHERE user_id = $1
		   AND workspace_sub_org_id = $2
		   AND available_tokens >= $3
		   AND bonus_tokens >= $3
		 RETURNING available_tokens, bonus_tokens`,
		[args.userId, args.workspaceSubOrgId, args.tokens]
	)
	const row = rows[0]
	if (!row) {
		throw new Error("Debit failed: insufficient free Qredits or wallet missing")
	}
	return row.available_tokens
}

async function insertCoverLedger(
	client: PoolClient,
	args: {
		userId: string
		workspaceSubOrgId: string
		tokens: number
		balanceAfter: number
		statementId: string
		actorUserId: string
		period: string
	}
): Promise<string> {
	const { rows } = await client.query<{ id: string }>(
		`INSERT INTO client_token_ledger (
			user_id, workspace_sub_org_id, amount_tokens, balance_after_tokens,
			entry_type, metadata, created_at
		) VALUES (
			$1, $2, $3, $4, 'admin_grant', $5::jsonb, NOW()
		) RETURNING id`,
		[
			args.userId,
			args.workspaceSubOrgId,
			-args.tokens,
			args.balanceAfter,
			JSON.stringify({
				kind: COVER_KIND,
				statementId: args.statementId,
				period: args.period,
				reason: `Free Qredit balance applied to ${args.period} postpaid usage`,
				adminActorId: args.actorUserId,
				tokens: args.tokens,
			}),
		]
	)
	return rows[0]!.id
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
