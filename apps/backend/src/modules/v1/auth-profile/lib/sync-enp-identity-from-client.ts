import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"
import { isInsideKycValidityWindow } from "./kyc-validity-window"

type IdentitySource = {
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
	identityLastExpiredAt: Date | null
	governmentIdValidUntil: Date | null
	governmentIdType: string | null
	governmentIdExpiryKind: "dated" | "none" | "unknown"
	governmentIdExpiryNoticeDismissals: string[]
	governmentIdExpiryNoticeSnoozeUntil: Date | null
	latestHypervergeTxnId: string | null
	hypervergeDedupeEnrolledAt?: Date | null
	hypervergeDedupeUid?: string | null
}

/** True when client (or any) HyperVerge identity is verified and still inside the validity window. */
export function isIdentityVerificationStillEffective(
	profile: IdentitySource,
	now = new Date()
): boolean {
	if (profile.identityStatus !== "verified" || !profile.identityVerifiedAt) {
		return false
	}

	if (!isInsideKycValidityWindow(profile.identityVerifiedAt, profile, now)) {
		return false
	}

	const gov = deriveGovernmentIdValidation(
		{
			governmentIdValidUntil: profile.governmentIdValidUntil,
			governmentIdExpiryNoticeDismissals: profile.governmentIdExpiryNoticeDismissals ?? [],
			governmentIdExpiryNoticeSnoozeUntil: profile.governmentIdExpiryNoticeSnoozeUntil,
		},
		now
	)
	return !gov.blocked
}

export type EnpIdentitySeedFromClient = {
	identityStatus: "verified"
	identityVerifiedAt: Date
	identityLastExpiredAt: null
	identityReverifyReason: null
	governmentIdValidUntil: Date | null
	governmentIdType: string | null
	governmentIdExpiryKind: "dated" | "none" | "unknown"
	latestHypervergeTxnId: string | null
	hypervergeDedupeEnrolledAt: Date | null
	hypervergeDedupeUid: string | null
}

/** Fields to seed a new ENP profile from a still-valid client KYC (or null if none). */
export function enpIdentitySeedFromClient(
	client: IdentitySource | null | undefined,
	now = new Date()
): EnpIdentitySeedFromClient | null {
	if (!client || !isIdentityVerificationStillEffective(client, now) || !client.identityVerifiedAt) {
		return null
	}
	return {
		identityStatus: "verified",
		identityVerifiedAt: client.identityVerifiedAt,
		identityLastExpiredAt: null,
		identityReverifyReason: null,
		governmentIdValidUntil: client.governmentIdValidUntil,
		governmentIdType: client.governmentIdType,
		governmentIdExpiryKind: client.governmentIdExpiryKind,
		latestHypervergeTxnId: client.latestHypervergeTxnId,
		hypervergeDedupeEnrolledAt: client.hypervergeDedupeEnrolledAt ?? null,
		hypervergeDedupeUid: client.hypervergeDedupeUid ?? null,
	}
}

/**
 * When a user becomes ENP after verifying as a client, copy still-valid client KYC onto the
 * ENP profile so Apply-as-ENP does not look like identity was lost (ENP defaults to `pending`).
 */
export async function syncEnpIdentityFromClientIfNeeded(userId: string): Promise<boolean> {
	try {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) return false
		if (enp.identityStatus === "verified" && enp.identityVerifiedAt) return false

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const seed = enpIdentitySeedFromClient(client ?? null)
		if (!seed) return false

		const now = new Date()
		await db
			.update(enpProfiles)
			.set({
				...seed,
				updatedAt: now,
			})
			.where(eq(enpProfiles.userId, userId))
		return true
	} catch (e) {
		console.error("[syncEnpIdentityFromClientIfNeeded] Failed:", e)
		return false
	}
}
