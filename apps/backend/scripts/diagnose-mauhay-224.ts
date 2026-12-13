/**
 * Readonly: why dcmauhay shows ₱224 vs Notario BI ₱168.
 * From apps/backend: node --import tsx scripts/diagnose-mauhay-224.ts
 */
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

async function main() {
	const { and, desc, eq } = await import("drizzle-orm")
	const {
		clientTokenLedger,
		notarioBillingInvoices,
		postpaidStatements,
		postpaidWaiveRequests,
		users,
	} = await import("@repo/db/schema")
	const { db, dbPool } = await import("../src/common/database/database.client")

	try {
		const [user] = await db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(eq(users.email, EMAIL))
			.limit(1)
		if (!user) {
			console.log(JSON.stringify({ error: "user not found" }))
			return
		}

		const [statement] = await db
			.select()
			.from(postpaidStatements)
			.where(eq(postpaidStatements.id, STATEMENT_ID))
			.limit(1)

		const notario = await db
			.select({
				id: notarioBillingInvoices.id,
				invoiceNumber: notarioBillingInvoices.invoiceNumber,
				status: notarioBillingInvoices.status,
				subtotalPhp: notarioBillingInvoices.subtotalPhp,
				vatPhp: notarioBillingInvoices.vatPhp,
				totalPhp: notarioBillingInvoices.totalPhp,
				periodStart: notarioBillingInvoices.periodStart,
				periodEnd: notarioBillingInvoices.periodEnd,
				paymentReportedAt: notarioBillingInvoices.paymentReportedAt,
				lines: notarioBillingInvoices.lines,
			})
			.from(notarioBillingInvoices)
			.where(eq(notarioBillingInvoices.enpUserId, user.id))
			.orderBy(desc(notarioBillingInvoices.periodStart))
			.limit(5)

		const ledger = statement
			? await db
					.select({
						id: clientTokenLedger.id,
						entryType: clientTokenLedger.entryType,
						amountTokens: clientTokenLedger.amountTokens,
						postpaidTokens: clientTokenLedger.postpaidTokens,
						postpaidStatementId: clientTokenLedger.postpaidStatementId,
						appointmentId: clientTokenLedger.appointmentId,
						createdAt: clientTokenLedger.createdAt,
						metadata: clientTokenLedger.metadata,
					})
					.from(clientTokenLedger)
					.where(eq(clientTokenLedger.postpaidStatementId, STATEMENT_ID))
					.orderBy(clientTokenLedger.createdAt)
			: []

		const waives = await db
			.select()
			.from(postpaidWaiveRequests)
			.where(eq(postpaidWaiveRequests.userId, user.id))
			.orderBy(desc(postpaidWaiveRequests.createdAt))
			.limit(20)

		console.log(
			JSON.stringify(
				{
					user,
					postpaidStatement: statement
						? {
								id: statement.id,
								status: statement.status,
								usageTokens: statement.usageTokens,
								subtotalPhp: statement.subtotalPhp,
								vatPhp: statement.vatPhp,
								amountPhp: statement.amountPhp,
								amountPaidPhp: statement.amountPaidPhp,
								dueAt: statement.dueAt,
								paidAt: statement.paidAt,
							}
						: null,
					notarioInvoices: notario,
					ledgerOnStatement: ledger,
					waiveRequests: waives,
					math: {
						fourQredits: "4 × ₱50 = ₱200 + 12% VAT ₱24 = ₱224",
						threeQredits: "3 × ₱50 = ₱150 + 12% VAT ₱18 = ₱168",
						gap: "1 Qredit (+VAT) = ₱56 — the waived consultation",
					},
				},
				null,
				2
			)
		)
	} finally {
		await dbPool.end()
	}
}

main().catch(e => {
	console.error(e)
	process.exit(1)
})
