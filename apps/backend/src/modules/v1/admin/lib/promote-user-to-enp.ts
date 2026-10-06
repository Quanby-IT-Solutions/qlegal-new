import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	globalProfileEnpStatuses,
	globalProfileIdentityStatuses,
	subOrgs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

const DEFAULT_PLATFORM_ID = "qlegal"

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "ENP", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

async function recordGlobalEnpPromotion(
	user: typeof users.$inferSelect,
	profilePlatformId: string,
	now: Date,
	completionFields: {
		certificateStatus: "certified"
		certificateId: string
		commissionValidUntil: Date
		scCommissionStatus: string
		identityVerifiedAt: Date
	}
) {
	if (!user.globalProfileId) return

	await db
		.insert(globalProfileIdentityStatuses)
		.values({
			globalProfileId: user.globalProfileId,
			identityStatus: "verified",
			identityVerifiedAt: completionFields.identityVerifiedAt,
			kycBypass: true,
			livenessBypass: true,
			sourcePlatformId: profilePlatformId,
			sourceUserId: user.id,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoUpdate({
			target: globalProfileIdentityStatuses.globalProfileId,
			set: {
				identityStatus: "verified",
				identityVerifiedAt: completionFields.identityVerifiedAt,
				kycBypass: true,
				livenessBypass: true,
				sourcePlatformId: profilePlatformId,
				sourceUserId: user.id,
				updatedAt: now,
			},
		})

	await db
		.insert(globalProfileEnpStatuses)
		.values({
			globalProfileId: user.globalProfileId,
			status: "active",
			certifiedAt: now,
			certificateStatus: completionFields.certificateStatus,
			certificateId: completionFields.certificateId,
			commissionValidUntil: completionFields.commissionValidUntil,
			scCommissionStatus: completionFields.scCommissionStatus,
			sourcePlatformId: profilePlatformId,
			sourceUserId: user.id,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoUpdate({
			target: globalProfileEnpStatuses.globalProfileId,
			set: {
				status: "active",
				certifiedAt: now,
				certificateStatus: completionFields.certificateStatus,
				certificateId: completionFields.certificateId,
				commissionValidUntil: completionFields.commissionValidUntil,
				scCommissionStatus: completionFields.scCommissionStatus,
				sourcePlatformId: profilePlatformId,
				sourceUserId: user.id,
				updatedAt: now,
			},
		})
}

/**
 * Admin bypass of course, exam, KYC and SC checks: creates or completes the ENP profile so the
 * user is a certified, verified, commission-active ENP. Existing profile values are kept; only
 * missing fields get placeholders. Same logic as `packages/db/scripts/promote-client-to-enp.ts`.
 */
export async function promoteUserToEnp(userId: string): Promise<{ created: boolean }> {
	const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
	if (!user || user.deletedAt) throw new ORPCError("NOT_FOUND", { message: "User not found" })
	if (user.platformRole && user.platformRole !== "none") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Platform staff accounts cannot be promoted to ENP.",
		})
	}
	const profilePlatformId = user.platformId ?? DEFAULT_PLATFORM_ID

	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	const [existingEnp] = await db
		.select()
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)

	const fromClient = client
		? { firstName: client.firstName, lastName: client.lastName, phone: client.phoneE164 }
		: { ...splitDisplayName(user.name), phone: null as string | null }

	const now = new Date()
	const commissionValidUntil = new Date(now)
	commissionValidUntil.setUTCFullYear(commissionValidUntil.getUTCFullYear() + 1)

	const completionFields = {
		phoneE164: existingEnp?.phoneE164?.trim() || fromClient.phone?.trim() || "+6391700000000",
		courseCompletedAt: existingEnp?.courseCompletedAt ?? now,
		certificateStatus: "certified" as const,
		certificateId: existingEnp?.certificateId ?? `ADMIN-ENP-${userId.slice(0, 8)}`,
		npnCommissionNo: existingEnp?.npnCommissionNo?.trim() || "ADMIN-NPN-0001",
		commissionValidUntil:
			existingEnp?.commissionValidUntil && existingEnp.commissionValidUntil > now
				? existingEnp.commissionValidUntil
				: commissionValidUntil,
		scCommissionStatus: "active",
		scCommissionStatusSyncedAt: now,
		scCommissionStatusAdminOverride: true,
		identityStatus: "verified" as const,
		identityVerifiedAt: now,
		rollNo: existingEnp?.rollNo?.trim() || "ADMIN-ROLL-0001",
		ptrNo: existingEnp?.ptrNo?.trim() || "ADMIN-PTR-0001",
		ibpNo: existingEnp?.ibpNo?.trim() || "ADMIN-IBP-0001",
		notaryAddress: existingEnp?.notaryAddress?.trim() || "Notarial Office",
		cityProvince: existingEnp?.cityProvince?.trim() || "Makati City, Metro Manila",
		directoryBaseFeePhp: existingEnp?.directoryBaseFeePhp ?? 500,
		directorySpecializations: existingEnp?.directorySpecializations?.length
			? existingEnp.directorySpecializations
			: ["acknowledgment", "jurat", "oath_affirmation"],
		directoryOfferedModes: existingEnp?.directoryOfferedModes?.length
			? existingEnp.directoryOfferedModes
			: ["remote", "in_person", "hybrid"],
		updatedAt: now,
	}

	if (existingEnp) {
		await db
			.update(enpProfiles)
			.set({
				firstName: existingEnp.firstName || fromClient.firstName,
				lastName: existingEnp.lastName || fromClient.lastName,
				platformId: profilePlatformId,
				...completionFields,
			})
			.where(eq(enpProfiles.userId, userId))
		await recordGlobalEnpPromotion(user, profilePlatformId, now, completionFields)
		return { created: false }
	}

	await db.transaction(async tx => {
		const [sub] = await tx
			.insert(subOrgs)
			.values({
				ownerId: userId,
				name: `${fromClient.firstName} ${fromClient.lastName}`.trim() || "ENP workspace",
				kind: "personal",
				platformId: profilePlatformId,
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: subOrgs.id })
		if (!sub) throw new Error("Failed to create ENP workspace")

		await tx.insert(enpProfiles).values({
			userId,
			platformId: profilePlatformId,
			subOrgId: sub.id,
			firstName: fromClient.firstName,
			lastName: fromClient.lastName,
			createdAt: now,
			...completionFields,
		})
	})
	await recordGlobalEnpPromotion(user, profilePlatformId, now, completionFields)
	return { created: true }
}
