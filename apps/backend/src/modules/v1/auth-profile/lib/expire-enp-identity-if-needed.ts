import { and, eq, isNotNull, lt } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"
import { isKycBypassed } from "./kyc-bypass"

const UNVERIFIED_IDENTITY_SET = {
	identityStatus: "unverified" as const,
	identityVerifiedAt: null,
	identityReverifyReason: null,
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
		if (await isKycBypassed(userId)) return false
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
 * Identity lapses only when the government ID expires (there is no time-based KYC window).
 *
 * @returns true if an expiry update was applied this call
 */
export async function expireIdentityIfNeeded(userId: string): Promise<boolean> {
	return expireIdentityIfGovernmentIdExpired(userId)
}

const STALE_IDENTITY_BATCH = 100

/** Batch-expire verified identities blocked by an expired government ID. */
export async function expireStaleVerifiedIdentities(
	now = new Date(),
	limit = STALE_IDENTITY_BATCH
): Promise<{ scanned: number; expired: number }> {
	const [govEnp, govClient] = await Promise.all([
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
	for (const row of [...govEnp, ...govClient]) {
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
