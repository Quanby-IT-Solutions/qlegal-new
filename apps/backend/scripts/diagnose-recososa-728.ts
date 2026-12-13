/**
 * Readonly: why recososalawfirm@gmail.com shows ₱728 in-app vs Notario BI ₱672.
 * From apps/backend: node --import tsx scripts/diagnose-recososa-728.ts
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

const EMAIL = "recososalawfirm@gmail.com"
const STATEMENT_ID = "ee878171-f7e2-4e22-8f0b-8bcd12a1b772"

async function main() {
	const { desc, eq } = await import("drizzle-orm")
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
			.select({
				id: postpaidStatements.id,
				status: postpaidStatements.status,
				usageTokens: postpaidStatements.usageTokens,
				subtotalPhp: postpaidStatements.subtotalPhp,
				vatPhp: postpaidStatements.vatPhp,
				amountPhp: postpaidStatements.amountPhp,
				amountPaidPhp: postpaidStatements.amountPaidPhp,
				dueAt: postpaidStatements.dueAt,
				paidAt: postpaidStatements.paidAt,
				settledAt: postpaidStatements.settledAt,
			})
			.from(postpaidStatements)
			.where(eq(postpaidStatements.id, STATEMENT_ID))
			.limit(1)

		const notario = await db
			.select({
				invoiceNumber: notarioBillingInvoices.invoiceNumber,
				status: notarioBillingInvoices.status,
				subtotalPhp: notarioBillingInvoices.subtotalPhp,
				vatPhp: notarioBillingInvoices.vatPhp,
				totalPhp: notarioBillingInvoices.totalPhp,
				periodStart: notarioBillingInvoices.periodStart,
				periodEnd: notarioBillingInvoices.periodEnd,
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
						appointmentId: clientTokenLedger.appointmentId,
						createdAt: clientTokenLedger.createdAt,
						metadata: clientTokenLedger.metadata,
					})
					.from(clientTokenLedger)
					.where(eq(clientTokenLedger.postpaidStatementId, STATEMENT_ID))
					.orderBy(clientTokenLedger.createdAt)
			: []

		const waives = await db
			.select({
				id: postpaidWaiveRequests.id,
				status: postpaidWaiveRequests.status,
				ledgerEntryId: postpaidWaiveRequests.ledgerEntryId,
				requestedTokens: postpaidWaiveRequests.requestedTokens,
				reason: postpaidWaiveRequests.reason,
				createdAt: postpaidWaiveRequests.createdAt,
				decidedAt: postpaidWaiveRequests.decidedAt,
			})
			.from(postpaidWaiveRequests)
			.where(eq(postpaidWaiveRequests.userId, user.id))
			.orderBy(desc(postpaidWaiveRequests.createdAt))
			.limit(20)

		const nov9Candidates = ledger.filter(row => {
			const d = row.createdAt
			return (
				d.getUTCFullYear() === 2026 &&
				d.getUTCMonth() === 10 &&
				d.getUTCDate() === 9 &&
				row.postpaidTokens > 0
			)
		})

		console.log(
			JSON.stringify(
				{
					user,
					postpaidStatement: statement,
					notarioInvoices: notario,
					ledgerOnStatement: ledger,
					nov9StillBillable: nov9Candidates,
					waiveRequests: waives,
					math: {
						inApp: "13 × ₱50 = ₱650 + ₱78 VAT = ₱728",
						notarioPdf: "12 × ₱50 = ₱600 + ₱72 VAT = ₱672",
						gap: "1 Qredit (+VAT) = ₱56 — Nov 9 consultation waived on PDF only",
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
