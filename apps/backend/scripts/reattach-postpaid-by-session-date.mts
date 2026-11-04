/**
 * Reattach postpaid ledger rows to a statement by session date
 * (`coalesce(appointments.scheduled_at, ledger.created_at)`), matching Accounting/Logs.
 *
 * Default target: Mikko (valendez.law@gmail.com) October 2026 personal-wallet statement.
 * Expected: attach +2 postpaid Qredits → usage_tokens 43 → 45 (₱2,150 → ₱2,250).
 * If candidates were on November (or unbilled), they are moved off that source.
 *
 * Usage (from apps/backend):
 *   export DATABASE_URL='…'   # staging/prod; overrides apps/backend/.env if set in shell
 *   # Dry-run (default — no writes unless DRY_RUN=0):
 *   node --import tsx scripts/reattach-postpaid-by-session-date.mts
 *   DRY_RUN=1 node --import tsx scripts/reattach-postpaid-by-session-date.mts
 *   # Apply:
 *   DRY_RUN=0 node --import tsx scripts/reattach-postpaid-by-session-date.mts
 *
 * Optional overrides:
 *   ENP_EMAIL=valendez.law@gmail.com
 *   PERIOD_KEY=2026-10
 *   STATEMENT_ID=…                 # pin target statement (skips period lookup)
 *   WORKSPACE_SUB_ORG_ID=…         # pin wallet (default: personal sub-org)
 *
 * Verification after DRY_RUN=0:
 *   1. Script prints before/after October usageTokens (expect 43 → 45 when Σ candidates = 2).
 *   2. Accounting Monthly usage / invoice CSV for that statement show 45 Qredits · ₱2,250.
 *   3. If rows came from another statement, that statement’s usage_tokens decreased by the same sum.
 *   4. Notarization Logs Oct session usage (~45) should now match the October bill when the gap was date-skew postpaid only.
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool, type PoolClient } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

/** Writes only when explicitly disabled. */
const dryRun = process.env.DRY_RUN !== "0" && process.env.DRY_RUN !== "false"
const enpEmail = (process.env.ENP_EMAIL ?? "valendez.law@gmail.com").trim()
const periodKey = (process.env.PERIOD_KEY ?? "2026-10").trim()
const statementIdOverride = (process.env.STATEMENT_ID ?? "").trim() || null
const workspaceOverride = (process.env.WORKSPACE_SUB_ORG_ID ?? "").trim() || null

const TOKEN_PHP_PER_TOKEN = 50
const POSTPAID_VAT_BPS = 1200
const POSTPAID_USAGE_CHARGE_TYPES = [
	"session_fee",
	"session_liveness",
	"session_documents",
	"session_livekit",
	"session_kyc",
	"session_time",
	"ren_reschedule",
	"storage_upgrade",
	"kyc",
] as const

const OPEN_STATEMENT_STATUSES = new Set(["pending_issue", "issued", "overdue", "paid"])

type StatementRow = {
	id: string
	user_id: string
	workspace_sub_org_id: string
	status: string
	usage_tokens: number
	subtotal_php: number
	vat_php: number
	amount_php: number
	period_start: Date
	period_end: Date
}

type CandidateRow = {
	id: string
	appointment_id: string | null
	scheduled_at: Date | null
	created_at: Date
	billable_at: Date
	entry_type: string
	postpaid_tokens: number
	postpaid_statement_id: string | null
	current_statement_status: string | null
	appointment_status: string | null
}

function computeAmounts(usageTokens: number): {
	subtotalPhp: number
	vatPhp: number
	amountPhp: number
} {
	const tokens = Math.max(0, Math.floor(Number(usageTokens) || 0))
	const subtotalPhp = tokens * TOKEN_PHP_PER_TOKEN
	const vatPhp =
		subtotalPhp <= 0 || POSTPAID_VAT_BPS <= 0
			? 0
			: Math.round((subtotalPhp * POSTPAID_VAT_BPS) / 10_000)
	return { subtotalPhp, vatPhp, amountPhp: subtotalPhp + vatPhp }
}

/** Keep legacy net-only statements (vat=0, amount = tokens×₱50) from gaining VAT on correction. */
function computeAmountsForStatement(
	usageTokens: number,
	current: Pick<StatementRow, "usage_tokens" | "subtotal_php" | "vat_php" | "amount_php">
): { subtotalPhp: number; vatPhp: number; amountPhp: number } {
	const tokens = Math.max(0, Math.floor(Number(usageTokens) || 0))
	const netOnly =
		Number(current.vat_php) === 0 &&
		Number(current.amount_php) === Number(current.usage_tokens) * TOKEN_PHP_PER_TOKEN
	if (netOnly) {
		const amountPhp = tokens * TOKEN_PHP_PER_TOKEN
		return {
			subtotalPhp: Number(current.subtotal_php) === 0 ? 0 : amountPhp,
			vatPhp: 0,
			amountPhp,
		}
	}
	return computeAmounts(tokens)
}

function parsePeriodKey(key: string): { periodStart: Date; periodEnd: Date } {
	const match = /^(\d{4})-(\d{2})$/.exec(key.trim())
	if (!match) throw new Error(`PERIOD_KEY must be YYYY-MM (got ${key})`)
	const year = Number(match[1])
	const month = Number(match[2])
	if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
		throw new Error(`Invalid PERIOD_KEY ${key}`)
	}
	// Asia/Manila is UTC+8 year-round: month start = UTC midnight of day 1 minus 8h.
	const manilaOffsetMs = 8 * 60 * 60_000
	const periodStart = new Date(Date.UTC(year, month - 1, 1) - manilaOffsetMs)
	const periodEnd = new Date(Date.UTC(year, month, 1) - manilaOffsetMs)
	return { periodStart, periodEnd }
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	const { periodStart, periodEnd } = parsePeriodKey(periodKey)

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

		let workspaceSubOrgId = workspaceOverride
		if (!workspaceSubOrgId) {
			const { rows: personal } = await pool.query<{ id: string }>(
				`SELECT id FROM sub_orgs
				 WHERE owner_id = $1 AND kind = 'personal' AND deleted_at IS NULL
				 ORDER BY created_at ASC
				 LIMIT 1`,
				[user.id]
			)
			workspaceSubOrgId = personal[0]?.id ?? null
			if (!workspaceSubOrgId) {
				throw new Error(`No personal sub-org for user ${user.id} (${user.email})`)
			}
		}

		let statement: StatementRow | undefined
		if (statementIdOverride) {
			const { rows } = await pool.query<StatementRow>(
				`SELECT id, user_id, workspace_sub_org_id, status, usage_tokens,
				        subtotal_php, vat_php, amount_php, period_start, period_end
				 FROM postpaid_statements WHERE id = $1 LIMIT 1`,
				[statementIdOverride]
			)
			statement = rows[0]
			if (!statement) throw new Error(`Statement not found: ${statementIdOverride}`)
			if (statement.user_id !== user.id) {
				throw new Error(
					`Statement ${statementIdOverride} belongs to ${statement.user_id}, not ${user.id}`
				)
			}
		} else {
			// Match by Manila calendar month of the period window (use end-1ms; stored
			// period_start offsets can land in the prior calendar month).
			const { rows } = await pool.query<StatementRow>(
				`SELECT id, user_id, workspace_sub_org_id, status, usage_tokens,
				        subtotal_php, vat_php, amount_php, period_start, period_end
				 FROM postpaid_statements
				 WHERE user_id = $1
				   AND workspace_sub_org_id = $2
				   AND to_char((period_end - interval '1 millisecond') AT TIME ZONE 'Asia/Manila', 'YYYY-MM') = $3
				 ORDER BY created_at ASC
				 LIMIT 1`,
				[user.id, workspaceSubOrgId, periodKey]
			)
			statement = rows[0]
			if (!statement) {
				throw new Error(
					`No statement for ${user.email} workspace=${workspaceSubOrgId} period=${periodKey} (${periodStart.toISOString()} → ${periodEnd.toISOString()})`
				)
			}
		}

		if (!OPEN_STATEMENT_STATUSES.has(statement.status)) {
			throw new Error(
				`Target statement status must be one of ${[...OPEN_STATEMENT_STATUSES].join(", ")} (got ${statement.status})`
			)
		}

		// Discover against the statement's own [period_start, period_end).
		const discoverStart = statement.period_start
		const discoverEnd = statement.period_end

		const { rows: candidates } = await pool.query<CandidateRow>(
			`SELECT
				l.id,
				l.appointment_id,
				a.scheduled_at,
				l.created_at,
				coalesce(a.scheduled_at, l.created_at) AS billable_at,
				l.entry_type,
				l.postpaid_tokens,
				l.postpaid_statement_id,
				s.status AS current_statement_status,
				a.status AS appointment_status
			 FROM client_token_ledger l
			 LEFT JOIN appointments a ON a.id = l.appointment_id
			 LEFT JOIN postpaid_statements s ON s.id = l.postpaid_statement_id
			 WHERE l.user_id = $1
			   AND l.workspace_sub_org_id = $2
			   AND l.postpaid_tokens > 0
			   AND l.entry_type = ANY($3::text[])
			   AND coalesce(a.scheduled_at, l.created_at) >= $4
			   AND coalesce(a.scheduled_at, l.created_at) < $5
			   AND (a.id IS NULL OR a.status = 'ended')
			   AND (l.postpaid_statement_id IS NULL OR l.postpaid_statement_id <> $6)
			 ORDER BY coalesce(a.scheduled_at, l.created_at) ASC, l.created_at ASC`,
			[
				user.id,
				statement.workspace_sub_org_id,
				[...POSTPAID_USAGE_CHARGE_TYPES],
				discoverStart,
				discoverEnd,
				statement.id,
			]
		)

		const attachTokens = candidates.reduce((sum, row) => sum + Number(row.postpaid_tokens || 0), 0)
		const unbilledTokens = candidates
			.filter(row => row.postpaid_statement_id == null)
			.reduce((sum, row) => sum + Number(row.postpaid_tokens || 0), 0)

		const bySourceStatement = new Map<string, number>()
		for (const row of candidates) {
			if (!row.postpaid_statement_id) continue
			bySourceStatement.set(
				row.postpaid_statement_id,
				(bySourceStatement.get(row.postpaid_statement_id) ?? 0) + Number(row.postpaid_tokens || 0)
			)
		}

		const afterUsage = statement.usage_tokens + attachTokens
		const afterAmounts = computeAmountsForStatement(afterUsage, statement)

		const plan = {
			event: "reattach_postpaid_by_session_date_plan",
			dryRun,
			projectRef,
			enpEmail: user.email,
			enpUserId: user.id,
			enpName: user.name,
			periodKey,
			periodStart: periodStart.toISOString(),
			periodEnd: periodEnd.toISOString(),
			targetStatement: {
				id: statement.id,
				status: statement.status,
				workspaceSubOrgId: statement.workspace_sub_org_id,
				usageTokensBefore: statement.usage_tokens,
				amountPhpBefore: statement.amount_php,
				usageTokensAfter: afterUsage,
				amountPhpAfter: afterAmounts.amountPhp,
				subtotalPhpAfter: afterAmounts.subtotalPhp,
				vatPhpAfter: afterAmounts.vatPhp,
			},
			candidates: candidates.map(row => ({
				ledgerId: row.id,
				appointmentId: row.appointment_id,
				appointmentStatus: row.appointment_status,
				scheduledAt: row.scheduled_at,
				createdAt: row.created_at,
				billableAt: row.billable_at,
				entryType: row.entry_type,
				postpaidTokens: row.postpaid_tokens,
				currentStatementId: row.postpaid_statement_id,
				currentStatementStatus: row.current_statement_status,
			})),
			attachTokens,
			unbilledTokensToMove: unbilledTokens,
			tokensFromOtherStatements: [...bySourceStatement.entries()].map(([id, tokens]) => ({
				statementId: id,
				tokens,
			})),
		}
		console.log(JSON.stringify(plan, null, 2))

		if (attachTokens <= 0 || candidates.length === 0) {
			throw new Error(
				"No candidate postpaid rows to attach (Σ postpaid_tokens = 0). Gap may be free/prepaid cover, not a bill fix."
			)
		}

		if (dryRun) {
			console.log(
				JSON.stringify({
					event: "reattach_postpaid_by_session_date_dry_run",
					hint: "Re-run with DRY_RUN=0 to apply",
					expectedOctUsage:
						attachTokens === 2 && statement.usage_tokens === 43
							? "43 → 45"
							: `${statement.usage_tokens} → ${afterUsage}`,
				})
			)
			return
		}

		const client = await pool.connect()
		try {
			await client.query("BEGIN")

			for (const [sourceStatementId, tokens] of bySourceStatement) {
				await detachFromSourceStatement(client, {
					sourceStatementId,
					ledgerIds: candidates
						.filter(row => row.postpaid_statement_id === sourceStatementId)
						.map(row => row.id),
					tokens,
				})
			}

			const ledgerIds = candidates.map(row => row.id)
			const { rowCount } = await client.query(
				`UPDATE client_token_ledger
				 SET postpaid_statement_id = $1
				 WHERE id = ANY($2::text[])
				   AND user_id = $3
				   AND workspace_sub_org_id = $4
				   AND postpaid_tokens > 0
				   AND (postpaid_statement_id IS NULL OR postpaid_statement_id <> $1)`,
				[statement.id, ledgerIds, user.id, statement.workspace_sub_org_id]
			)
			if ((rowCount ?? 0) !== ledgerIds.length) {
				throw new Error(
					`Attach mismatch: expected ${ledgerIds.length} rows, updated ${rowCount ?? 0}`
				)
			}

			if (unbilledTokens > 0) {
				const { rows: walletRows } = await client.query<{
					postpaid_unbilled_tokens: number
				}>(
					`SELECT postpaid_unbilled_tokens
					 FROM client_token_wallets
					 WHERE user_id = $1 AND workspace_sub_org_id = $2
					 FOR UPDATE`,
					[user.id, statement.workspace_sub_org_id]
				)
				const beforeUnbilled = Number(walletRows[0]?.postpaid_unbilled_tokens ?? 0)
				const moved = Math.min(unbilledTokens, Math.max(0, beforeUnbilled))
				if (moved > 0) {
					await client.query(
						`UPDATE client_token_wallets
						 SET postpaid_unbilled_tokens = postpaid_unbilled_tokens - $3,
						     updated_at = NOW()
						 WHERE user_id = $1 AND workspace_sub_org_id = $2`,
						[user.id, statement.workspace_sub_org_id, moved]
					)
				}
			}

			const { rows: updatedTarget } = await client.query<StatementRow>(
				`UPDATE postpaid_statements
				 SET usage_tokens = $2,
				     subtotal_php = $3,
				     vat_php = $4,
				     amount_php = $5,
				     updated_at = NOW()
				 WHERE id = $1
				 RETURNING id, user_id, workspace_sub_org_id, status, usage_tokens,
				           subtotal_php, vat_php, amount_php, period_start, period_end`,
				[
					statement.id,
					afterUsage,
					afterAmounts.subtotalPhp,
					afterAmounts.vatPhp,
					afterAmounts.amountPhp,
				]
			)

			await client.query("COMMIT")

			console.log(
				JSON.stringify({
					event: "reattach_postpaid_by_session_date_applied",
					attachedLedgerIds: ledgerIds,
					attachTokens,
					targetStatement: {
						id: updatedTarget[0]?.id,
						status: updatedTarget[0]?.status,
						usageTokensBefore: statement.usage_tokens,
						usageTokensAfter: updatedTarget[0]?.usage_tokens,
						amountPhpBefore: statement.amount_php,
						amountPhpAfter: updatedTarget[0]?.amount_php,
					},
					sourceStatementsAdjusted: [...bySourceStatement.entries()].map(([id, tokens]) => ({
						statementId: id,
						tokensRemoved: tokens,
					})),
				})
			)
		} catch (error) {
			await client.query("ROLLBACK")
			throw error
		} finally {
			client.release()
		}
	} finally {
		await pool.end()
	}
}

async function detachFromSourceStatement(
	client: PoolClient,
	args: { sourceStatementId: string; ledgerIds: string[]; tokens: number }
): Promise<void> {
	const { rows } = await client.query<StatementRow>(
		`SELECT id, user_id, workspace_sub_org_id, status, usage_tokens,
		        subtotal_php, vat_php, amount_php, period_start, period_end
		 FROM postpaid_statements
		 WHERE id = $1
		 FOR UPDATE`,
		[args.sourceStatementId]
	)
	const source = rows[0]
	if (!source) {
		throw new Error(`Source statement missing: ${args.sourceStatementId}`)
	}
	if (!OPEN_STATEMENT_STATUSES.has(source.status)) {
		throw new Error(
			`Cannot detach from source statement ${source.id} with status ${source.status}`
		)
	}

	await client.query(
		`UPDATE client_token_ledger
		 SET postpaid_statement_id = NULL
		 WHERE id = ANY($1::text[])
		   AND postpaid_statement_id = $2`,
		[args.ledgerIds, args.sourceStatementId]
	)

	const nextUsage = Math.max(0, source.usage_tokens - args.tokens)
	const amounts = computeAmountsForStatement(nextUsage, source)
	await client.query(
		`UPDATE postpaid_statements
		 SET usage_tokens = $2,
		     subtotal_php = $3,
		     vat_php = $4,
		     amount_php = $5,
		     updated_at = NOW()
		 WHERE id = $1`,
		[source.id, nextUsage, amounts.subtotalPhp, amounts.vatPhp, amounts.amountPhp]
	)

	// Rows moved from another statement were already billed; returning them to unbilled
	// briefly would inflate unbilled — we reattach to the target in the same transaction,
	// so do not bump postpaid_unbilled_tokens for previously attached rows.
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
