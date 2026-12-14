/**
 * One-off qsign-prod: approve the Nov 6 consultation waive for dcmauhay@yahoo.com
 * so the in-app statement matches Notario BI-2026-0154 (₱168 / 3 Qredits), then
 * mark the statement settled (already paid on Billing Dec 2).
 *
 * From apps/backend:
 *   node --import tsx scripts/approve-mauhay-waive.ts
 *   APPLY=1 node --import tsx scripts/approve-mauhay-waive.ts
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

const EMAIL = "dcmauhay@yahoo.com"
const STATEMENT_ID = "463c8742-f991-47a8-b4e4-c125e6d1550b"
/** Nov 6 consultation session_fee — the waived row on BI-2026-0154. */
const LEDGER_ID = "4355d942-c329-4165-913a-e15248e366e9"
const WAIVE_TOKENS = 1
const ACTOR = "dev-user-super-admin"
const PAID_AT = new Date("2026-12-02T00:00:00.000Z")
const APPLY = process.env.APPLY === "1"

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))
	console.log("Mode:", APPLY ? "APPLY" : "DRY_RUN")

	const { and, eq, isNotNull } = await import("drizzle-orm")
	const {
		auditEvents,
		clientTokenLedger,
		clientTokenWallets,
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
				status: "settled",
				usageTokens: usageAfter,
				...amounts,
				amountPaidPhp: amounts.amountPhp,
			},
			ledger: { id: ledger.id, postpaidTokens: 0 },
			waive: { requestedTokens: WAIVE_TOKENS, status: "approved" },
		}

		console.log(JSON.stringify({ user, before, after }, null, 2))

		if (!APPLY) {
			console.log("\nDry-run only. Re-run with APPLY=1 to approve waive + settle.")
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
					"Ops sync: consultation waived on Notario Billing BI-2026-0154 (paid Dec 2). Align in-app statement to ₱168 / 3 Qredits.",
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
					amountPaidPhp: amounts.amountPhp,
					status: "settled",
					paidAt: PAID_AT,
					settledAt: now,
					paymentIntentId: null,
					updatedAt: now,
					metadata: {
						...(statement.metadata ?? {}),
						opsWaiveSync: {
							at: now.toISOString(),
							waiveRequestId: waiveId,
							ledgerEntryId: ledger.id,
							waiveTokens: WAIVE_TOKENS,
							notarioInvoice: "BI-2026-0154",
							note: "Waive approved + settled to match Notario Billing paid invoice",
						},
					},
				})
				.where(eq(postpaidStatements.id, STATEMENT_ID))

			await tx
				.update(clientTokenWallets)
				.set({ postpaidSuspendedAt: null, updatedAt: now })
				.where(
					and(
						eq(clientTokenWallets.userId, user.id),
						eq(clientTokenWallets.workspaceSubOrgId, statement.workspaceSubOrgId),
						isNotNull(clientTokenWallets.postpaidSuspendedAt)
					)
				)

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
					notarioInvoice: "BI-2026-0154",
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
				paidAt: postpaidStatements.paidAt,
				settledAt: postpaidStatements.settledAt,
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
