/**
 * One-off qsign-prod: approve Oct 22 DSWD Affidavit incomplete-REN waive for
 * yen.rase@raselaw.com on her already-settled October statement.
 *
 * Waives 3 Qredits (₱168 VAT-incl). Leaves amount_paid_php unchanged so the
 * ₱168 overpayment stays visible for accounting to reimburse outside the app.
 *
 * From apps/backend:
 *   node --import tsx scripts/approve-rase-oct-dswd-waive.ts
 *   APPLY=1 node --import tsx scripts/approve-rase-oct-dswd-waive.ts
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

const EMAIL = "yen.rase@raselaw.com"
const STATEMENT_ID = "5196f53e-79cd-4757-a403-97b8194d65aa"
/** Oct 22 DSWD_Affidavit_of_Support_FILLED session_fee — incomplete REN 5-005-10-2026. */
const LEDGER_ID = "9f7a32d4-33d7-4037-bdf1-00683b760ff4"
const WAIVE_TOKENS = 3
const ACTOR = "dev-user-super-admin"
const APPLY = process.env.APPLY === "1"

const WAIVE_REASON =
	"Incomplete REN (ENB 5-005-10-2026): DSWD_Affidavit_of_Support_FILLED — affiant was abroad; geotagging failed; could not join REN. Client fees refunded via GCash. Requested via email to Quanby Accounting."
const APPROVED_REASON =
	"Approved: incomplete REN never notarized; ENP refunded client. Accounting to reimburse ENP ₱168 overpayment outside the app."

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))
	console.log("Mode:", APPLY ? "APPLY" : "DRY_RUN")

	const { and, eq, inArray } = await import("drizzle-orm")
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

		const [existingWaive] = await db
			.select({
				id: postpaidWaiveRequests.id,
				status: postpaidWaiveRequests.status,
			})
			.from(postpaidWaiveRequests)
			.where(
				and(
					eq(postpaidWaiveRequests.ledgerEntryId, LEDGER_ID),
					inArray(postpaidWaiveRequests.status, ["pending", "approved"])
				)
			)
			.limit(1)
		if (existingWaive) {
			throw new Error(
				`Active waive already exists on ledger: ${existingWaive.id} (${existingWaive.status})`
			)
		}

		const usageAfter = Math.max(0, statement.usageTokens - WAIVE_TOKENS)
		const amounts = computePostpaidStatementAmounts(usageAfter)
		const amountPaidPhp = statement.amountPaidPhp ?? 0
		const overpaymentPhp = Math.max(0, amountPaidPhp - amounts.amountPhp)

		const before = {
			statement: {
				status: statement.status,
				usageTokens: statement.usageTokens,
				subtotalPhp: statement.subtotalPhp,
				vatPhp: statement.vatPhp,
				amountPhp: statement.amountPhp,
				amountPaidPhp,
			},
			ledger: { id: ledger.id, postpaidTokens: ledger.postpaidTokens },
		}
		const after = {
			statement: {
				status: statement.status,
				usageTokens: usageAfter,
				...amounts,
				amountPaidPhp,
				overpaymentPhp,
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
				reason: WAIVE_REASON,
				enpRefundedClient: true,
				approvedReason: APPROVED_REASON,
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
					updatedAt: now,
					metadata: {
						...(statement.metadata ?? {}),
						opsWaiveSync: {
							at: now.toISOString(),
							waiveRequestId: waiveId,
							ledgerEntryId: ledger.id,
							waiveTokens: WAIVE_TOKENS,
							enbEntry: "5-005-10-2026",
							overpaymentPhp,
							note: "Incomplete REN waived; amount_paid unchanged. Accounting to reimburse ENP ₱168 outside the app.",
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
					enbEntry: "5-005-10-2026",
					overpaymentPhp,
					before,
					after,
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
				metadata: postpaidStatements.metadata,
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
				enpRefundedClient: postpaidWaiveRequests.enpRefundedClient,
				approvedReason: postpaidWaiveRequests.approvedReason,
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
