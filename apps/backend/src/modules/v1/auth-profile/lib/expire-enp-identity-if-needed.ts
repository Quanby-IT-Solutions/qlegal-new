import { and, eq, isNotNull, isNull, lt, lte, or } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"
import { isInsideKycValidityWindow, kycValidityMs } from "./kyc-validity-window"

const UNVERIFIED_IDENTITY_SET = {
	identityStatus: "unverified" as const,
	identityVerifiedAt: null,
	identityReverifyReason: null,
}

/**
 * True when a verified identity cannot be proven still inside the KYC window.
 * Dedupe-enrolled profiles never time out — face auth re-proves identity on each liveness check.
 */
export function shouldExpireVerifiedIdentity(
	identityStatus: string,
	identityVerifiedAt: Date | null,
	now = new Date(),
	dedupe: { hypervergeDedupeEnrolledAt?: Date | null; hypervergeDedupeUid?: string | null } = {}
): boolean {
	if (identityStatus !== "verified") return false
	return !isInsideKycValidityWindow(identityVerifiedAt, dedupe, now)
}

async function markEnpIdentityExpired(userId: string, now: Date): Promise<void> {
	await db
		.update(enpProfiles)
		.set({
			...UNVERIFIED_IDENTITY_SET,
			identityLastExpiredAt: now,
			updatedAt: now,
		})
		.where(eq(enpProfiles.userId, userId))
}

async function markClientIdentityExpired(userId: string, now: Date): Promise<void> {
	await db
		.update(clientProfiles)
		.set({
			...UNVERIFIED_IDENTITY_SET,
			identityLastExpiredAt: now,
			updatedAt: now,
		})
		.where(eq(clientProfiles.userId, userId))
}

/**
 * When the saved government ID expiration date has passed, reset HyperVerge identity so the user must
 * complete KYC again (typically with a renewed ID).
 */
export async function expireIdentityIfGovernmentIdExpired(userId: string): Promise<boolean> {
	try {
		let expired = false
		const now = new Date()

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (enp?.identityStatus === "verified") {
			const validation = deriveGovernmentIdValidation({
				governmentIdValidUntil: enp.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: enp.governmentIdExpiryNoticeDismissals ?? [],
				governmentIdExpiryNoticeSnoozeUntil: enp.governmentIdExpiryNoticeSnoozeUntil,
			})
			if (validation.blocked) {
				await markEnpIdentityExpired(userId, now)
				expired = true
			}
		}

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (client?.identityStatus === "verified") {
			const validation = deriveGovernmentIdValidation({
				governmentIdValidUntil: client.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: client.governmentIdExpiryNoticeDismissals ?? [],
				governmentIdExpiryNoticeSnoozeUntil: client.governmentIdExpiryNoticeSnoozeUntil,
			})
			if (validation.blocked) {
				await markClientIdentityExpired(userId, now)
				expired = true
			}
		}

		return expired
	} catch (e) {
		console.error("[expireIdentityIfGovernmentIdExpired] Failed:", e)
		return false
	}
}

/**
 * If ENP identity is verified, not dedupe-enrolled, and older than `KYC_VERIFICATION_VALIDITY_DAYS`,
 * reset to require re-verification (quanby `expireUserKycIfNeeded` parity).
 *
 * @returns true if an expiry update was applied this call
 */
export async function expireEnpIdentityIfNeeded(userId: string): Promise<boolean> {
	try {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (
			!enp ||
			!shouldExpireVerifiedIdentity(enp.identityStatus, enp.identityVerifiedAt, new Date(), enp)
		) {
			return false
		}

		await markEnpIdentityExpired(userId, new Date())
		return true
	} catch (e) {
		console.error("[expireEnpIdentityIfNeeded] Failed:", e)
		return false
	}
}

/** Same validity window as ENP, for principal (client) HyperVerge identity on `client_profiles`. */
export async function expireClientIdentityIfNeeded(userId: string): Promise<boolean> {
	try {
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (
			!client ||
			!shouldExpireVerifiedIdentity(
				client.identityStatus,
				client.identityVerifiedAt,
				new Date(),
				client
			)
		) {
			return false
		}

		await markClientIdentityExpired(userId, new Date())
		return true
	} catch (e) {
		console.error("[expireClientIdentityIfNeeded] Failed:", e)
		return false
	}
}

/** Government-ID expiry plus the KYC window (non-enrolled profiles only) for ENP and client profiles. */
export async function expireIdentityIfNeeded(userId: string): Promise<boolean> {
	const gov = await expireIdentityIfGovernmentIdExpired(userId)
	const enp = await expireEnpIdentityIfNeeded(userId)
	const client = await expireClientIdentityIfNeeded(userId)
	return gov || enp || client
}

const STALE_IDENTITY_BATCH = 100

function staleVerifiedCutoff(now: Date): Date {
	return new Date(now.getTime() - kycValidityMs())
}

/**
 * Batch-expire verified identities past the KYC window, missing `identityVerifiedAt`,
 * or blocked by an expired government ID.
 */
export async function expireStaleVerifiedIdentities(
	now = new Date(),
	limit = STALE_IDENTITY_BATCH
): Promise<{ scanned: number; expired: number }> {
	const cutoff = staleVerifiedCutoff(now)
	const staleWindow = and(
		or(isNull(enpProfiles.hypervergeDedupeEnrolledAt), isNull(enpProfiles.hypervergeDedupeUid)),
		or(isNull(enpProfiles.identityVerifiedAt), lte(enpProfiles.identityVerifiedAt, cutoff))
	)
	const clientStaleWindow = and(
		or(
			isNull(clientProfiles.hypervergeDedupeEnrolledAt),
			isNull(clientProfiles.hypervergeDedupeUid)
		),
		or(isNull(clientProfiles.identityVerifiedAt), lte(clientProfiles.identityVerifiedAt, cutoff))
	)

	const [staleEnp, staleClient, govEnp, govClient] = await Promise.all([
		db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(and(eq(enpProfiles.identityStatus, "verified"), staleWindow))
			.limit(limit),
		db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(and(eq(clientProfiles.identityStatus, "verified"), clientStaleWindow))
			.limit(limit),
		db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(
				and(
					eq(enpProfiles.identityStatus, "verified"),
					isNotNull(enpProfiles.governmentIdValidUntil),
					lt(enpProfiles.governmentIdValidUntil, now)
				)
			)
			.limit(limit),
		db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(
				and(
					eq(clientProfiles.identityStatus, "verified"),
					isNotNull(clientProfiles.governmentIdValidUntil),
					lt(clientProfiles.governmentIdValidUntil, now)
				)
			)
			.limit(limit),
	])

	const seen = new Set<string>()
	const userIds: string[] = []
	for (const row of [...staleEnp, ...staleClient, ...govEnp, ...govClient]) {
		if (seen.has(row.userId)) continue
		seen.add(row.userId)
		userIds.push(row.userId)
		if (userIds.length >= limit) break
	}

	let expired = 0
	for (const userId of userIds) {
		if (await expireIdentityIfNeeded(userId)) expired += 1
	}

	return { scanned: userIds.length, expired }
}
