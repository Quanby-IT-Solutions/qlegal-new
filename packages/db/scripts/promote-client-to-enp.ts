/**
 * Dev-only: promote a client account to a fully onboarded Lawyer (skips course, exam, LMS).
 * They stay a Lawyer, not an ENP, until their commission certificate is approved.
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
		npnCommissionNo: existingEnp?.npnCommissionNo?.trim() || "NPN-2026-00001",
		commissionValidUntil,
		scCommissionStatus: "active",
		scCommissionStatusSyncedAt: now,
		scCommissionStatusAdminOverride: true,
		identityStatus: "verified" as const,
		identityVerifiedAt: now,
		rollNo: existingEnp?.rollNo?.trim() || "0001",
		ptrNo: existingEnp?.ptrNo?.trim() || "0000001",
		ibpNo: existingEnp?.ibpNo?.trim() || "00001",
		ulasCompliance: existingEnp?.ulasCompliance?.trim() || "N/A",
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

	await db.transaction(async tx => {
		if (existingEnp) {
			await tx
				.update(enpProfiles)
				.set({
					firstName: existingEnp.firstName || fromClient.firstName,
					lastName: existingEnp.lastName || fromClient.lastName,
					...enpCompletionFields,
				})
				.where(eq(enpProfiles.userId, user.id))

			console.log(`Updated ENP profile for ${email} (${user.id})`)
		} else {
			const [sub] = await tx
				.insert(subOrgs)
				.values({
					ownerId: user.id,
					name: `${fromClient.firstName} ${fromClient.lastName}`.trim() || "ENP workspace",
					kind: "personal",
					createdAt: now,
					updatedAt: now,
				})
				.returning()

			if (!sub) throw new Error("Failed to create sub-organization")

			await tx.insert(enpProfiles).values({
				userId: user.id,
				subOrgId: sub.id,
				firstName: fromClient.firstName,
				lastName: fromClient.lastName,
				createdAt: now,
				...enpCompletionFields,
			})

			console.log(`Created ENP profile for ${email} (${user.id})`)
		}

		// Same table and shape as AdminService.insertAudit (the endpoint writes admin_user_promoted_to_enp);
		// there is no actor to record here. Same transaction as the promote: both land or neither does.
		await tx.insert(auditEvents).values({
			actorUserId: null,
			subOrgId: null,
			eventType: "cli_user_promoted_to_enp",
			targetTable: "enp_profiles",
			targetId: user.id,
			payload: { created: !existingEnp, source: "packages/db/scripts/promote-client-to-enp.ts" },
		})
	})

	console.log("")
	console.log(
		"Done. They stay a Lawyer until their commission certificate is approved. Sign out and back in (or hard-refresh) to refresh the session."
	)
	console.log(
		`LMS certification path: ${lmsPath ? "yes (course mark sufficient)" : "no (certificate set)"}`
	)
	console.log("Client profile is kept — you can still act as a client when needed.")
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
