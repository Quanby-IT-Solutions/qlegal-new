/**
 * Dev-only: promote a client account to a fully onboarded ENP (skips course, exam, LMS).
 *
 * Usage (from repo root):
 *   pnpm db:promote-enp vegaclarence77@gmail.com
 *   pnpm db:promote-enp -- vegaclarence77@gmail.com
 *
 * Loads env from apps/backend/.env when present.
 */
import { resolve } from "node:path"
import { config } from "dotenv"
import { eq } from "drizzle-orm"

import { createDBClient } from "../src/client.js"
import { auditEvents, clientProfiles, enpProfiles, subOrgs, users } from "../src/schema.js"

config({ path: resolve(process.cwd(), "apps/backend/.env") })
config({ path: resolve(process.cwd(), ".env") })
config()

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Dev", lastName: "ENP" }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function assertDevOnly(): void {
	const nodeEnv = process.env.NODE_ENV?.trim()
	if (nodeEnv === "production" && process.env.ALLOW_DEV_ENP_BYPASS !== "true") {
		console.error(
			"Refusing to run in production. Set ALLOW_DEV_ENP_BYPASS=true only on a local/staging DB you control."
		)
		process.exit(1)
	}
}

async function main(): Promise<void> {
	assertDevOnly()

	const emailArg = process.argv.slice(2).find(arg => arg !== "--" && !arg.startsWith("-"))
	const email = emailArg?.trim().toLowerCase()
	if (!email) {
		console.error("Usage: pnpm -F @repo/db db:promote-enp -- <user-email>")
		process.exit(1)
	}

	const db = createDBClient()
	const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
	if (!user || user.deletedAt) {
		console.error(`No active user found for email: ${email}`)
		process.exit(1)
	}

	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, user.id))
		.limit(1)

	const [existingEnp] = await db
		.select()
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, user.id))
		.limit(1)

	const fromClient = client
		? { firstName: client.firstName, lastName: client.lastName, phone: client.phoneE164 }
		: { ...splitDisplayName(user.name), phone: null as string | null }
	const phone = existingEnp?.phoneE164?.trim() || fromClient.phone?.trim() || "+6391700000000"

	const now = new Date()
	const commissionValidUntil = new Date(now)
	commissionValidUntil.setUTCFullYear(commissionValidUntil.getUTCFullYear() + 1)

	const lmsPath = Boolean(process.env.LMS_INTEGRATION_BASE_URL?.trim())

	const enpCompletionFields = {
		phoneE164: phone,
		courseCompletedAt: now,
		...(lmsPath
			? {}
			: {
					certificateStatus: "certified" as const,
					certificateId: existingEnp?.certificateId ?? `DEV-ENP-${user.id.slice(0, 8)}`,
				}),
		// An ENP is a profile with an approved commission certificate (see promoteUserToEnp).
		commissionCertificateStatus: "approved" as const,
		// No admin is acting here, so no reviewer is invented; an audit row records the promotion.
		...(existingEnp?.commissionCertificateStatus === "approved"
			? {}
			: { commissionCertificateReviewedAt: null, commissionCertificateReviewedByUserId: null }),
		npnCommissionNo: existingEnp?.npnCommissionNo?.trim() || "DEV-NPN-0001",
		commissionValidUntil,
		scCommissionStatus: "active",
		scCommissionStatusSyncedAt: now,
		scCommissionStatusAdminOverride: true,
		identityStatus: "verified" as const,
		identityVerifiedAt: now,
		rollNo: existingEnp?.rollNo?.trim() || "DEV-ROLL-0001",
		ptrNo: existingEnp?.ptrNo?.trim() || "DEV-PTR-0001",
		ibpNo: existingEnp?.ibpNo?.trim() || "DEV-IBP-0001",
		notaryAddress: existingEnp?.notaryAddress?.trim() || "Dev Notarial Office",
		cityProvince: existingEnp?.cityProvince?.trim() || "Makati City, Metro Manila",
		directoryBaseFeePhp: existingEnp?.directoryBaseFeePhp ?? 500,
		directorySpecializations: existingEnp?.directorySpecializations?.length
			? existingEnp.directorySpecializations
			: (["acknowledgment", "jurat", "oath_affirmation", "signature_witnessing"] as string[]),
		directoryOfferedModes: existingEnp?.directoryOfferedModes?.length
			? existingEnp.directoryOfferedModes
			: (["remote", "in_person", "hybrid"] as string[]),
		updatedAt: now,
	}

	if (existingEnp) {
		await db
			.update(enpProfiles)
			.set({
				firstName: existingEnp.firstName || fromClient.firstName,
				lastName: existingEnp.lastName || fromClient.lastName,
				...enpCompletionFields,
			})
			.where(eq(enpProfiles.userId, user.id))

		console.log(`Updated ENP profile for ${email} (${user.id})`)
	} else {
		const [sub] = await db
			.insert(subOrgs)
			.values({
				ownerId: user.id,
				name: `${fromClient.firstName} ${fromClient.lastName}`.trim() || "ENP workspace",
				kind: "personal",
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!sub) {
			console.error("Failed to create sub-organization")
			process.exit(1)
		}

		await db.insert(enpProfiles).values({
			userId: user.id,
			subOrgId: sub.id,
			firstName: fromClient.firstName,
			lastName: fromClient.lastName,
			createdAt: now,
			...enpCompletionFields,
		})

		console.log(`Created ENP profile for ${email} (${user.id})`)
	}

	// Same table and shape as AdminService.insertAudit; there is no actor to record.
	await db.insert(auditEvents).values({
		actorUserId: null,
		subOrgId: null,
		eventType: "cli_user_promoted_to_enp",
		targetTable: "enp_profiles",
		targetId: user.id,
		payload: { created: !existingEnp, source: "packages/db/scripts/promote-client-to-enp.ts" },
	})

	console.log("")
	console.log("Done. Sign out and sign back in (or hard-refresh) so the session picks up role=enp.")
	console.log(
		`LMS certification path: ${lmsPath ? "yes (course mark sufficient)" : "no (certificate set)"}`
	)
	console.log("Client profile is kept — you can still act as a client when needed.")
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
