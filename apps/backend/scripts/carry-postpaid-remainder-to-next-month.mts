/**
 * Close an underpaid postpaid statement at the amount already paid, and stamp the
 * unpaid remainder onto the next month's statement as priorPeriodCarryover (with
 * attribution metadata on both rows).
 *
 * Default: Atty Mikko October 2026 → November 2026 (₱202 VAT shortfall) on notario-legit.
 *
 * Usage (from apps/backend):
 *   export DATABASE_URL='…notario-legit…'
 *   DRY_RUN=1 node --import tsx scripts/carry-postpaid-remainder-to-next-month.mts
 *   pnpm exec nest build
 *   node --import tsx scripts/carry-postpaid-remainder-to-next-month.mts
 *
 * Optional:
 *   ENP_EMAIL=… STATEMENT_ID=… CARRY_PHP=202 TARGET_PERIOD=2026-11 ACTOR_USER_ID=…
 */
import "reflect-metadata"

import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const enpEmail = (process.env.ENP_EMAIL ?? "valendez.law@gmail.com").trim()
const statementId =
	(process.env.STATEMENT_ID ?? "f7cf6c02-35df-4665-ae96-924c45c87cbf").trim()
const carryPhp = Math.floor(Number(process.env.CARRY_PHP ?? "202"))
const targetPeriodKey = (process.env.TARGET_PERIOD ?? "2026-11").trim()
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()
const CARRY_KIND = "prior_period_vat_shortfall_carryover"
const CARRY_NOTE =
	"Unpaid remainder (VAT shortfall) from October after ₱2,150 bank payment"

/** Asia/Manila month key → [period_start, period_end) as used by postpaid_statements. */
function periodBoundsFromMonthKey(periodKey: string): { periodStart: Date; periodEnd: Date } {
	const match = /^(\d{4})-(\d{2})$/.exec(periodKey)
	if (!match) throw new Error(`TARGET_PERIOD must be YYYY-MM (got ${periodKey})`)
	const year = Number(match[1])
	const month = Number(match[2])
	if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
		throw new Error(`Invalid TARGET_PERIOD ${periodKey}`)
	}
	const manilaOffsetMs = 8 * 60 * 60_000
	return {
		periodStart: new Date(Date.UTC(year, month - 1, 1) - manilaOffsetMs),
		periodEnd: new Date(Date.UTC(year, month, 1) - manilaOffsetMs),
	}
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	if (!Number.isFinite(carryPhp) || carryPhp <= 0) {
		throw new Error("CARRY_PHP must be a positive integer")
	}

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	const { periodStart, periodEnd } = periodBoundsFromMonthKey(targetPeriodKey)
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
			subtotal_php: number
			vat_php: number
			amount_php: number
			amount_paid_php: number
			period_start: Date
			period_end: Date
			metadata: Record<string, unknown> | null
			payment_intent_id: string | null
		}>(
			`SELECT id, user_id, workspace_sub_org_id, status, usage_tokens,
			        subtotal_php, vat_php, amount_php, amount_paid_php,
			        period_start, period_end, metadata, payment_intent_id
			 FROM postpaid_statements WHERE id = $1 LIMIT 1`,
			[statementId]
		)
		const october = statements[0]
		if (!october) throw new Error(`Statement not found: ${statementId}`)
		if (october.user_id !== user.id) {
			throw new Error(
				`Statement ${statementId} belongs to ${october.user_id}, not ${user.id} (${enpEmail})`
			)
		}

		const remaining = Math.max(0, october.amount_php - october.amount_paid_php)
		const alreadyCarried =
			october.metadata &&
			typeof october.metadata === "object" &&
			Number((october.metadata as { carriedForwardPhp?: unknown }).carriedForwardPhp) === carryPhp

		const { rows: novemberRows } = await pool.query<{
			id: string
			status: string
			usage_tokens: number
			amount_php: number
			metadata: Record<string, unknown> | null
		}>(
			`SELECT id, status, usage_tokens, amount_php, metadata
			 FROM postpaid_statements
			 WHERE user_id = $1
			   AND workspace_sub_org_id = $2
			   AND period_start = $3
			 LIMIT 1`,
			[user.id, october.workspace_sub_org_id, periodStart]
		)
		const november = novemberRows[0] ?? null
		const novemberHasCarry =
			november?.metadata &&
			typeof november.metadata === "object" &&
			Number(
				(
					(november.metadata as { priorPeriodCarryover?: { amountPhp?: unknown } })
						.priorPeriodCarryover ?? {}
				).amountPhp
			) === carryPhp

		const plan = {
			event: "carry_postpaid_remainder_plan",
			dryRun,
			projectRef,
			enpEmail: user.email,
			enpName: user.name,
			enpUserId: user.id,
			carryPhp,
			targetPeriodKey,
			periodStart: periodStart.toISOString(),
			periodEnd: periodEnd.toISOString(),
			october: {
				id: october.id,
				status: october.status,
				usageTokens: october.usage_tokens,
				subtotalPhp: october.subtotal_php,
				vatPhp: october.vat_php,
				amountPhp: october.amount_php,
				amountPaidPhp: october.amount_paid_php,
				remainingPhp: remaining,
				alreadyCarried: Boolean(alreadyCarried),
			},
			november: november
				? {
						id: november.id,
						status: november.status,
						usageTokens: november.usage_tokens,
						amountPhp: november.amount_php,
						hasCarryover: Boolean(novemberHasCarry),
					}
				: null,
			note: CARRY_NOTE,
		}
		console.log(JSON.stringify(plan))

		if (alreadyCarried && novemberHasCarry && ["paid", "settled"].includes(october.status)) {
			console.log(JSON.stringify({ event: "carry_postpaid_remainder_already_done" }))
			return
		}

		if (!["issued", "overdue"].includes(october.status) && !alreadyCarried) {
			throw new Error(
				`October status must be issued/overdue to carry (got ${october.status}); aborting`
			)
		}
		if (!alreadyCarried && remaining !== carryPhp) {
			throw new Error(
				`Remaining ₱${remaining} does not match CARRY_PHP ₱${carryPhp}; aborting`
			)
		}
		if (!alreadyCarried && october.amount_paid_php <= 0) {
			throw new Error("October has no amount_paid_php; aborting")
		}

		// Close October at what was paid: keep subtotal, shrink VAT to paid − subtotal.
		const paidPhp = october.amount_paid_php
		const closedSubtotal = october.subtotal_php
		const closedVat = Math.max(0, paidPhp - closedSubtotal)
		const closedAmount = paidPhp

		const octoberMetadata = {
			...(october.metadata ?? {}),
			carriedForwardPhp: carryPhp,
			carriedToPeriod: targetPeriodKey,
			reason: CARRY_KIND,
			originalAmountPhp: october.amount_php,
			originalVatPhp: october.vat_php,
			originalSubtotalPhp: october.subtotal_php,
			note: `₱${carryPhp} carried to ${targetPeriodKey}: ${CARRY_NOTE}`,
			carriedAt: new Date().toISOString(),
			carriedByUserId: actorUserId,
		}

		const novemberCarryover = {
			fromStatementId: october.id,
			period: "2026-10",
			amountPhp: carryPhp,
			bankReferenceNo: "PC-NDBMOB-20261101-46832928",
			note: CARRY_NOTE,
			kind: CARRY_KIND,
		}

		if (dryRun) {
			console.log(
				JSON.stringify({
					event: "carry_postpaid_remainder_dry_run",
					octoberWouldBecome: {
						amountPhp: closedAmount,
						subtotalPhp: closedSubtotal,
						vatPhp: closedVat,
						amountPaidPhp: paidPhp,
						status: "paid→settled via adminMarkStatementPaid",
						metadata: octoberMetadata,
					},
					novemberWouldReceive: {
						priorPeriodCarryover: novemberCarryover,
						amountPhpDelta: carryPhp,
					},
				})
			)
			return
		}

		await pool.query(
			`UPDATE postpaid_statements
			 SET amount_php = $2,
			     subtotal_php = $3,
			     vat_php = $4,
			     amount_paid_php = $5,
			     metadata = $6::jsonb,
			     payment_intent_id = NULL,
			     updated_at = NOW()
			 WHERE id = $1`,
			[
				october.id,
				closedAmount,
				closedSubtotal,
				closedVat,
				paidPhp,
				JSON.stringify(octoberMetadata),
			]
		)
		console.log(
			JSON.stringify({
				event: "carry_postpaid_remainder_october_closed_amounts",
				statementId: october.id,
				amountPhp: closedAmount,
				vatPhp: closedVat,
				amountPaidPhp: paidPhp,
			})
		)

		const useDist = existsSync(resolve(__dirname, "../dist/app.module.js"))
		if (!useDist) {
			throw new Error("Build the backend first (pnpm exec nest build) so dist/ is available")
		}

		console.log(JSON.stringify({ event: "carry_postpaid_remainder_nest_boot" }))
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
			const view = await postpaid.adminMarkStatementPaid(
				october.id,
				actorUserId,
				`Carried ₱${carryPhp} unpaid remainder to ${targetPeriodKey}: ${CARRY_NOTE}`
			)
			console.log(
				JSON.stringify({
					event: "carry_postpaid_remainder_october_settled",
					statementId: october.id,
					status: view.status,
					amountPhp: view.amountPhp,
					amountPaidPhp: view.amountPaidPhp,
				})
			)
		} finally {
			await app.close()
		}

		if (november) {
			const mergedMeta = {
				...(november.metadata ?? {}),
				priorPeriodCarryover: novemberCarryover,
			}
			await pool.query(
				`UPDATE postpaid_statements
				 SET amount_php = subtotal_php + vat_php + $2,
				     metadata = $3::jsonb,
				     updated_at = NOW()
				 WHERE id = $1`,
				[november.id, carryPhp, JSON.stringify(mergedMeta)]
			)
			console.log(
				JSON.stringify({
					event: "carry_postpaid_remainder_november_updated",
					statementId: november.id,
					carryPhp,
				})
			)
		} else {
			const { rows: inserted } = await pool.query<{ id: string }>(
				`INSERT INTO postpaid_statements (
					user_id, workspace_sub_org_id, period_start, period_end,
					usage_tokens, subtotal_php, vat_php, amount_php, amount_paid_php,
					status, metadata, created_at, updated_at
				) VALUES (
					$1, $2, $3, $4,
					0, 0, 0, $5, 0,
					'pending_issue', $6::jsonb, NOW(), NOW()
				)
				ON CONFLICT (user_id, workspace_sub_org_id, period_start) DO UPDATE
				SET metadata = postpaid_statements.metadata || EXCLUDED.metadata,
				    amount_php = postpaid_statements.subtotal_php + postpaid_statements.vat_php + $5,
				    updated_at = NOW()
				RETURNING id`,
				[
					user.id,
					october.workspace_sub_org_id,
					periodStart,
					periodEnd,
					carryPhp,
					JSON.stringify({ priorPeriodCarryover: novemberCarryover }),
				]
			)
			console.log(
				JSON.stringify({
					event: "carry_postpaid_remainder_november_created",
					statementId: inserted[0]?.id,
					carryPhp,
				})
			)
		}

		const verify = await pool.query<{
			id: string
			status: string
			amount_php: number
			amount_paid_php: number
			vat_php: number
			subtotal_php: number
			period_start: Date
			metadata: Record<string, unknown> | null
		}>(
			`SELECT id, status, amount_php, amount_paid_php, vat_php, subtotal_php, period_start, metadata
			 FROM postpaid_statements
			 WHERE id = $1
			    OR (user_id = $2 AND workspace_sub_org_id = $3 AND period_start = $4)
			 ORDER BY period_start`,
			[october.id, user.id, october.workspace_sub_org_id, periodStart]
		)
		console.log(
			JSON.stringify({
				event: "carry_postpaid_remainder_verified",
				statements: verify.rows.map(r => ({
					id: r.id,
					status: r.status,
					periodStart: r.period_start,
					subtotalPhp: r.subtotal_php,
					vatPhp: r.vat_php,
					amountPhp: r.amount_php,
					amountPaidPhp: r.amount_paid_php,
					carriedForwardPhp: (r.metadata as { carriedForwardPhp?: number } | null)
						?.carriedForwardPhp,
					priorPeriodCarryover: (r.metadata as { priorPeriodCarryover?: unknown } | null)
						?.priorPeriodCarryover,
				})),
			})
		)
	} finally {
		await pool.end()
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
