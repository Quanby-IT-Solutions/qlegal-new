import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "ENP", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

/**
 * Admin bypass of course, exam, KYC and SC checks: creates or completes the ENP profile so the
 * user is a certified, verified, commission-active ENP. Existing profile values are kept; only
 * missing fields get placeholders. Same logic as `packages/db/scripts/promote-client-to-enp.ts`.
 *
 * The approval is recorded like `approveEnpCommissionCertificate` records one: the acting admin is
 * the reviewer and now is the reviewed-at. When no actor is known both stay empty, never invented.
 * A profile that was already approved keeps whoever approved it.
 */
export async function promoteUserToEnp(
	userId: string,
	actorUserId?: string | null
): Promise<{ created: boolean }> {
	const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
	if (!user || user.deletedAt) throw new ORPCError("NOT_FOUND", { message: "User not found" })
	if (user.platformRole && user.platformRole !== "none") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Platform staff accounts cannot be promoted to ENP.",
		})
	}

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
		// An ENP is, by the directory's and the notarization guard's definition, a profile with an
		// approved commission certificate. Without this the promoted account reads as a lawyer.
		commissionCertificateStatus: "approved" as const,
		commissionCertificateRejectionReason: null,
		...(existingEnp?.commissionCertificateStatus === "approved"
			? {}
			: {
					commissionCertificateReviewedAt: actorUserId ? now : null,
					commissionCertificateReviewedByUserId: actorUserId ?? null,
				}),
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
			: ["acknowledgment", "jurat", "oath_affirmation", "signature_witnessing"],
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
				...completionFields,
			})
			.where(eq(enpProfiles.userId, userId))
		return { created: false }
	}

	await db.transaction(async tx => {
		const [sub] = await tx
			.insert(subOrgs)
			.values({
				ownerId: userId,
				name: `${fromClient.firstName} ${fromClient.lastName}`.trim() || "ENP workspace",
				kind: "personal",
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: subOrgs.id })
		if (!sub) throw new Error("Failed to create ENP workspace")

		await tx.insert(enpProfiles).values({
			userId,
			subOrgId: sub.id,
			firstName: fromClient.firstName,
			lastName: fromClient.lastName,
			createdAt: now,
			...completionFields,
		})
	})
	return { created: true }
}
