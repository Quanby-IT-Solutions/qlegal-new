import { and, eq, isNotNull, isNull, lt, lte, or } from "drizzle-orm"

import { clientProfiles, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"

const UNVERIFIED_IDENTITY_SET = {
	identityStatus: "unverified" as const,
	identityVerifiedAt: null,
}

function kycValidityMs(): number {
	return env.KYC_VERIFICATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000
}

/** True when a verified identity cannot be proven still inside the KYC window. */
export function shouldExpireVerifiedIdentity(
	identityStatus: string,
	identityVerifiedAt: Date | null,
	now = new Date()
): boolean {
	if (identityStatus !== "verified") return false
	if (!identityVerifiedAt) return true
	return now.getTime() - identityVerifiedAt.getTime() >= kycValidityMs()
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
 * If ENP identity is verified and older than {@link env.KYC_VERIFICATION_VALIDITY_DAYS}, reset to require
 * re-verification (quanby `expireUserKycIfNeeded` parity).
 *
 * @returns true if an expiry update was applied this call
 */
export async function expireEnpIdentityIfNeeded(userId: string): Promise<boolean> {
	try {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp || !shouldExpireVerifiedIdentity(enp.identityStatus, enp.identityVerifiedAt)) {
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
			!shouldExpireVerifiedIdentity(client.identityStatus, client.identityVerifiedAt)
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

/** Government-ID expiry plus the 14-day KYC window for ENP and client profiles. */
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
	const staleWindow = or(
		isNull(enpProfiles.identityVerifiedAt),
		lte(enpProfiles.identityVerifiedAt, cutoff)
	)
	const clientStaleWindow = or(
		isNull(clientProfiles.identityVerifiedAt),
		lte(clientProfiles.identityVerifiedAt, cutoff)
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
