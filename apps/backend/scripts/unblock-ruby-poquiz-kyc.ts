/**
 * One-off: Unblock ruby@poquizmail.com identity_required lobby gate on qsign-prod.
 *
 * Mirrors admin setUserKycBypass(true): kyc_bypass + both profiles verified.
 *
 * From apps/backend:
 *   node --import tsx scripts/unblock-ruby-poquiz-kyc.ts
 *   APPLY=1 node --import tsx scripts/unblock-ruby-poquiz-kyc.ts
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

const TARGET_EMAIL = "ruby@poquizmail.com"
const APPLY = process.env.APPLY === "1"

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))
	console.log("Mode:", APPLY ? "APPLY" : "DRY_RUN")

	const { and, eq, gte, lt, or } = await import("drizzle-orm")
	const { appointments, clientProfiles, enpProfiles, users } = await import("@repo/db/schema")
	const { db, dbPool } = await import("../src/common/database/database.client")

	try {
		const [user] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				platformRole: users.platformRole,
				kycBypass: users.kycBypass,
			})
			.from(users)
			.where(eq(users.email, TARGET_EMAIL))
			.limit(1)

		if (!user) {
			throw new Error(`User not found for ${TARGET_EMAIL}`)
		}

		const [client] = await db
			.select({
				identityStatus: clientProfiles.identityStatus,
				identityVerifiedAt: clientProfiles.identityVerifiedAt,
				governmentIdValidUntil: clientProfiles.governmentIdValidUntil,
				identityLastExpiredAt: clientProfiles.identityLastExpiredAt,
				identityReviewReason: clientProfiles.identityReviewReason,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, user.id))
			.limit(1)

		const [enp] = await db
			.select({
				identityStatus: enpProfiles.identityStatus,
				identityVerifiedAt: enpProfiles.identityVerifiedAt,
				governmentIdValidUntil: enpProfiles.governmentIdValidUntil,
				identityLastExpiredAt: enpProfiles.identityLastExpiredAt,
				identityReviewReason: enpProfiles.identityReviewReason,
				identityReverifyReason: enpProfiles.identityReverifyReason,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, user.id))
			.limit(1)

		// Asia/Manila "today" window in UTC for scheduledAt filtering
		const now = new Date()
		const manilaOffsetMs = 8 * 60 * 60 * 1000
		const manilaNow = new Date(now.getTime() + manilaOffsetMs)
		const manilaDayStart = new Date(
			Date.UTC(
				manilaNow.getUTCFullYear(),
				manilaNow.getUTCMonth(),
				manilaNow.getUTCDate(),
				0,
				0,
				0
			) - manilaOffsetMs
		)
		const manilaDayEnd = new Date(manilaDayStart.getTime() + 24 * 60 * 60 * 1000)

		const todaysApts = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				status: appointments.status,
				scheduledAt: appointments.scheduledAt,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
				sessionMode: appointments.sessionMode,
			})
			.from(appointments)
			.where(
				and(
					or(eq(appointments.clientUserId, user.id), eq(appointments.enpUserId, user.id)),
					gte(appointments.scheduledAt, manilaDayStart),
					lt(appointments.scheduledAt, manilaDayEnd)
				)
			)
			.orderBy(appointments.scheduledAt)

		const diagnosis = {
			user,
			clientProfile: client ?? null,
			enpProfile: enp ?? null,
			todaysAppointments: todaysApts.map(a => ({
				...a,
				roleOnAppointment:
					a.enpUserId === user.id ? "enp" : a.clientUserId === user.id ? "client" : "unknown",
			})),
			wouldSet: {
				users: { kycBypass: true },
				profiles: {
					identityStatus: "verified",
					identityVerifiedAt: "(now)",
					identityLastExpiredAt: null,
					identityReviewReason: null,
					identityReverifyReason: null,
				},
			},
		}

		console.log(JSON.stringify(diagnosis, null, 2))

		if (!APPLY) {
			console.log("\nDry-run only. Re-run with APPLY=1 to unlock.")
			return
		}

		const stamp = new Date()
		const verifiedEnp = {
			identityStatus: "verified" as const,
			identityVerifiedAt: stamp,
			identityLastExpiredAt: null,
			identityReviewReason: null,
			identityReverifyReason: null,
			updatedAt: stamp,
		}
		const verifiedClient = {
			identityStatus: "verified" as const,
			identityVerifiedAt: stamp,
			identityLastExpiredAt: null,
			identityReviewReason: null,
			updatedAt: stamp,
		}

		await db.transaction(async tx => {
			await tx
				.update(users)
				.set({ kycBypass: true, updatedAt: stamp })
				.where(eq(users.id, user.id))

			if (enp) {
				await tx.update(enpProfiles).set(verifiedEnp).where(eq(enpProfiles.userId, user.id))
			}
			if (client) {
				await tx
					.update(clientProfiles)
					.set(verifiedClient)
					.where(eq(clientProfiles.userId, user.id))
			}
		})

		const [userAfter] = await db
			.select({
				id: users.id,
				email: users.email,
				kycBypass: users.kycBypass,
			})
			.from(users)
			.where(eq(users.id, user.id))
			.limit(1)

		const [clientAfter] = await db
			.select({
				identityStatus: clientProfiles.identityStatus,
				identityVerifiedAt: clientProfiles.identityVerifiedAt,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, user.id))
			.limit(1)

		const [enpAfter] = await db
			.select({
				identityStatus: enpProfiles.identityStatus,
				identityVerifiedAt: enpProfiles.identityVerifiedAt,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, user.id))
			.limit(1)

		console.log(
			"\nApplied:",
			JSON.stringify(
				{
					user: userAfter,
					clientProfile: clientAfter ?? null,
					enpProfile: enpAfter ?? null,
				},
				null,
				2
			)
		)
		console.log("Ruby can refresh the lobby and Enter REN.")
	} finally {
		await dbPool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
