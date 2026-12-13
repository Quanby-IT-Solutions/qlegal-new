/**
 * One-off qsign-prod: approve Nov 9 consultation waive for recososalawfirm@gmail.com
 * so in-app statement matches Notario BI-2026-0149 (₱672 / 12 Qredits).
 * Statement stays overdue — Billing invoice is unpaid.
 *
 * From apps/backend:
 *   node --import tsx scripts/approve-recososa-waive.ts
 *   APPLY=1 node --import tsx scripts/approve-recososa-waive.ts
 */
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { config } from "dotenv"

config({ path: resolve(process.cwd(), ".env") })

const dbEnvPath =
	"/Users/clarencevega/Documents/quanby_projects/qlegal-7-16/qlegal-new/packages/db/.env"
const prodLine = readFileSync(dbEnvPath, "utf8")
	.split("\n")
	.map(l => l.trim())
	.find(l => l.startsWith("DATABASE_URL=") && l.includes("dolmsdzbzysewsrimbby"))
if (!prodLine) throw new Error("qsign-prod DATABASE_URL not found")
process.env.DATABASE_URL = prodLine
	.replace(/^DATABASE_URL=/, "")
	.replace(/^"|"$/g, "")
	.replace(":5432/", ":6543/")
process.env.DATABASE_POOL_MAX = "1"

const EMAIL = "recososalawfirm@gmail.com"
const STATEMENT_ID = "ee878171-f7e2-4e22-8f0b-8bcd12a1b772"
/** Nov 9 consultation session_fee — waived on BI-2026-0149. */
const LEDGER_ID = "34d4de23-fc03-4d8e-aac2-07bda5142fc0"
const WAIVE_TOKENS = 1
const ACTOR = "dev-user-super-admin"
const APPLY = process.env.APPLY === "1"

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))
	console.log("Mode:", APPLY ? "APPLY" : "DRY_RUN")

	const { eq } = await import("drizzle-orm")
	const {
		auditEvents,
		clientTokenLedger,
		postpaidStatements,
		postpaidWaiveRequests,
		users,
	} = await import("@repo/db/schema")
	const { computePostpaidStatementAmounts } =
		await import("../src/modules/v1/postpaid/lib/postpaid-amount")
	const { db, dbPool } = await import("../src/common/database/database.client")

	try {
		const [user] = await db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(eq(users.email, EMAIL))
			.limit(1)
		if (!user) throw new Error(`User not found: ${EMAIL}`)

		const [statement] = await db
			.select()
			.from(postpaidStatements)
			.where(eq(postpaidStatements.id, STATEMENT_ID))
			.limit(1)
		if (!statement) throw new Error(`Statement not found: ${STATEMENT_ID}`)
		if (statement.userId !== user.id) throw new Error("Statement does not belong to user")

		const [ledger] = await db
			.select()
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.id, LEDGER_ID))
			.limit(1)
		if (!ledger) throw new Error(`Ledger not found: ${LEDGER_ID}`)
		if (ledger.postpaidStatementId !== STATEMENT_ID) {
			throw new Error("Ledger is not on the target statement")
		}
		if (ledger.postpaidTokens < WAIVE_TOKENS) {
			throw new Error(
				`Ledger postpaidTokens=${ledger.postpaidTokens}; expected >= ${WAIVE_TOKENS}`
			)
		}

		const usageAfter = Math.max(0, statement.usageTokens - WAIVE_TOKENS)
		const amounts = computePostpaidStatementAmounts(usageAfter)

		const before = {
			statement: {
				status: statement.status,
				usageTokens: statement.usageTokens,
				subtotalPhp: statement.subtotalPhp,
				vatPhp: statement.vatPhp,
				amountPhp: statement.amountPhp,
				amountPaidPhp: statement.amountPaidPhp,
			},
			ledger: { id: ledger.id, postpaidTokens: ledger.postpaidTokens },
		}
		const after = {
			statement: {
				status: statement.status,
				usageTokens: usageAfter,
				...amounts,
				amountPaidPhp: statement.amountPaidPhp,
			},
			ledger: { id: ledger.id, postpaidTokens: 0 },
			waive: { requestedTokens: WAIVE_TOKENS, status: "approved" },
		}

		console.log(JSON.stringify({ user, before, after }, null, 2))

		if (!APPLY) {
			console.log("\nDry-run only. Re-run with APPLY=1 to approve waive.")
			return
		}

		const now = new Date()
		const waiveId = randomUUID()

		await db.transaction(async tx => {
			await tx.insert(postpaidWaiveRequests).values({
				id: waiveId,
				userId: user.id,
				workspaceSubOrgId: statement.workspaceSubOrgId,
				ledgerEntryId: ledger.id,
				requestedTokens: WAIVE_TOKENS,
				status: "approved",
				reason:
					"Ops sync: consultation waived on Notario Billing BI-2026-0149. Align in-app statement to ₱672 / 12 Qredits.",
				enpRefundedClient: false,
				decidedByUserId: ACTOR,
				decidedAt: now,
				createdAt: now,
				updatedAt: now,
			})

			await tx
				.update(clientTokenLedger)
				.set({ postpaidTokens: 0 })
				.where(eq(clientTokenLedger.id, ledger.id))

			await tx
				.update(postpaidStatements)
				.set({
					usageTokens: usageAfter,
					subtotalPhp: amounts.subtotalPhp,
					vatPhp: amounts.vatPhp,
					amountPhp: amounts.amountPhp,
					paymentIntentId: null,
					updatedAt: now,
					metadata: {
						...(statement.metadata ?? {}),
						opsWaiveSync: {
							at: now.toISOString(),
							waiveRequestId: waiveId,
							ledgerEntryId: ledger.id,
							waiveTokens: WAIVE_TOKENS,
							notarioInvoice: "BI-2026-0149",
							note: "Waive approved to match Notario Billing invoice (still unpaid/overdue)",
						},
					},
				})
				.where(eq(postpaidStatements.id, STATEMENT_ID))

			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: ACTOR,
				subOrgId: null,
				eventType: "postpaid_waive_ops_sync_approved",
				targetTable: "postpaid_waive_requests",
				targetId: waiveId,
				payload: {
					userId: user.id,
					statementId: STATEMENT_ID,
					ledgerEntryId: ledger.id,
					waiveTokens: WAIVE_TOKENS,
					before,
					after,
					notarioInvoice: "BI-2026-0149",
				},
			})
		})

		const [stmtAfter] = await db
			.select({
				id: postpaidStatements.id,
				status: postpaidStatements.status,
				usageTokens: postpaidStatements.usageTokens,
				subtotalPhp: postpaidStatements.subtotalPhp,
				vatPhp: postpaidStatements.vatPhp,
				amountPhp: postpaidStatements.amountPhp,
				amountPaidPhp: postpaidStatements.amountPaidPhp,
			})
			.from(postpaidStatements)
			.where(eq(postpaidStatements.id, STATEMENT_ID))
			.limit(1)

		const [ledgerAfter] = await db
			.select({
				id: clientTokenLedger.id,
				postpaidTokens: clientTokenLedger.postpaidTokens,
			})
			.from(clientTokenLedger)
			.where(eq(clientTokenLedger.id, LEDGER_ID))
			.limit(1)

		const [waiveAfter] = await db
			.select({
				id: postpaidWaiveRequests.id,
				status: postpaidWaiveRequests.status,
				requestedTokens: postpaidWaiveRequests.requestedTokens,
			})
			.from(postpaidWaiveRequests)
			.where(eq(postpaidWaiveRequests.id, waiveId))
			.limit(1)

		console.log("\nApplied:", JSON.stringify({ stmtAfter, ledgerAfter, waiveAfter }, null, 2))
	} finally {
		await dbPool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
