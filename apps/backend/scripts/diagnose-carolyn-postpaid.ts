/**
 * Readonly diagnose: atty.carolynpsalcedo@gmail.com postpaid pause on qsign-prod.
 *
 * From apps/backend:
 *   node --import tsx scripts/diagnose-carolyn-postpaid.ts
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { config } from "dotenv"

config({ path: resolve(process.cwd(), ".env") })

const dbEnvPath =
	"/Users/clarencevega/Documents/quanby_projects/qlegal-7-16/qlegal-new/packages/db/.env"
const dbEnvText = readFileSync(dbEnvPath, "utf8")
const prodLine = dbEnvText
	.split("\n")
	.map(line => line.trim())
	.find(line => line.startsWith("DATABASE_URL=") && line.includes("dolmsdzbzysewsrimbby"))
if (!prodLine) throw new Error(`qsign-prod DATABASE_URL not found in ${dbEnvPath}`)
process.env.DATABASE_URL = prodLine
	.replace(/^DATABASE_URL=/, "")
	.replace(/^"|"$/g, "")
	.replace(":5432/", ":6543/")
process.env.DATABASE_POOL_MAX = "1"

const EMAIL = "atty.carolynpsalcedo@gmail.com"
const STATEMENT_ID = "b10e6836-b35d-479c-af97-f898470b7975"

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))

	const { and, desc, eq, gte, lt, or } = await import("drizzle-orm")
	const { appointments, clientTokenWallets, enpProfiles, postpaidStatements, users } =
		await import("@repo/db/schema")
	const { db, dbPool } = await import("../src/common/database/database.client")

	try {
		const [user] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
			})
			.from(users)
			.where(eq(users.email, EMAIL))
			.limit(1)

		if (!user) {
			console.log(JSON.stringify({ error: "user not found", email: EMAIL }, null, 2))
			return
		}

		const statements = await db
			.select({
				id: postpaidStatements.id,
				status: postpaidStatements.status,
				billingScope: postpaidStatements.billingScope,
				workspaceSubOrgId: postpaidStatements.workspaceSubOrgId,
				periodStart: postpaidStatements.periodStart,
				periodEnd: postpaidStatements.periodEnd,
				dueAt: postpaidStatements.dueAt,
				paidAt: postpaidStatements.paidAt,
				settledAt: postpaidStatements.settledAt,
				issuedAt: postpaidStatements.issuedAt,
				amountPhp: postpaidStatements.amountPhp,
				amountPaidPhp: postpaidStatements.amountPaidPhp,
				usageTokens: postpaidStatements.usageTokens,
			})
			.from(postpaidStatements)
			.where(eq(postpaidStatements.userId, user.id))
			.orderBy(desc(postpaidStatements.periodStart))

		const wallets = await db
			.select({
				userId: clientTokenWallets.userId,
				workspaceSubOrgId: clientTokenWallets.workspaceSubOrgId,
				availableTokens: clientTokenWallets.availableTokens,
				postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens,
				postpaidSuspendedAt: clientTokenWallets.postpaidSuspendedAt,
				updatedAt: clientTokenWallets.updatedAt,
			})
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, user.id))

		const target = statements.find(s => s.id === STATEMENT_ID) ?? null
		const overdue = statements.filter(s => s.status === "overdue")

		const now = new Date()
		const manilaOffsetMs = 8 * 60 * 60 * 1000
		const manilaNow = new Date(now.getTime() + manilaOffsetMs)
		const dayStart = new Date(
			Date.UTC(
				manilaNow.getUTCFullYear(),
				manilaNow.getUTCMonth(),
				manilaNow.getUTCDate(),
				0,
				0,
				0
			) - manilaOffsetMs
		)
		const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)

		const todays = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				status: appointments.status,
				scheduledAt: appointments.scheduledAt,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(
				and(
					or(eq(appointments.enpUserId, user.id), eq(appointments.clientUserId, user.id)),
					gte(appointments.scheduledAt, dayStart),
					lt(appointments.scheduledAt, dayEnd)
				)
			)
			.orderBy(appointments.scheduledAt)

		const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
		const until = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
		const nearbyAsEnp = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				status: appointments.status,
				scheduledAt: appointments.scheduledAt,
				workspaceSubOrgId: appointments.workspaceSubOrgId,
				enpFirmSubOrgId: appointments.enpFirmSubOrgId,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.enpUserId, user.id),
					gte(appointments.scheduledAt, since),
					lt(appointments.scheduledAt, until)
				)
			)
			.orderBy(appointments.scheduledAt)

		const [enp] = await db
			.select({
				certificateStatus: enpProfiles.certificateStatus,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
				identityStatus: enpProfiles.identityStatus,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, user.id))
			.limit(1)

		console.log(
			JSON.stringify(
				{
					user,
					targetStatement: target,
					overdueStatements: overdue,
					allStatements: statements,
					wallets,
					enp,
					todaysAppointments: todays.map(a => ({
						...a,
						role: a.enpUserId === user.id ? "enp" : "client",
					})),
					nearbyAsEnp,
					diagnosis: {
						invoiceShowsPaid: target ? ["paid", "settled"].includes(target.status) : false,
						stillSuspended: wallets.some(w => w.postpaidSuspendedAt != null),
						hasOtherOverdue: overdue.length > 0,
						paidAtManila: target?.paidAt
							? new Date(target.paidAt.getTime() + manilaOffsetMs).toISOString()
							: null,
						dueAt: target?.dueAt ?? null,
						paidAfterDue:
							target?.paidAt && target?.dueAt
								? target.paidAt.getTime() > target.dueAt.getTime()
								: null,
						likelyCause:
							wallets.some(w => w.postpaidSuspendedAt != null) && overdue.length > 0
								? "other_overdue_keeps_suspension"
								: wallets.some(w => w.postpaidSuspendedAt != null) && overdue.length === 0
									? "stale_suspension_needs_lift"
									: !wallets.some(w => w.postpaidSuspendedAt != null)
										? "not_suspended_postpaid_should_work"
										: "unknown",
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

main().catch(err => {
	console.error(err)
	process.exit(1)
})
