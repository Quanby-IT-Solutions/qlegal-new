import { and, eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, globalProfileIdentityStatuses, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { isKycBypassed } from "@/modules/v1/auth-profile/lib/kyc-bypass"

export type ProfileKycRole = "client" | "enp"

export type ProfileKycContext = "booking" | "meeting" | "applyEnp" | "platformEntry"

const PLATFORM_ENTRY_KYC_DETAIL = "Complete identity verification before entering the platform."

const APPLY_ENP_KYC_DETAIL =
	"Complete identity verification on your Profile before applying as an ENP."

function bookingDetail(role: ProfileKycRole): string {
	if (role === "client") {
		return "Complete identity verification on your Profile before booking an appointment."
	}
	return "Complete identity verification on your Profile before starting a session."
}

function meetingDetail(role: ProfileKycRole): string {
	if (role === "client") {
		return "Complete identity verification on your Profile before joining this meeting."
	}
	return "Complete identity verification on your Profile before starting this session."
}

function detailForContext(role: ProfileKycRole, context: ProfileKycContext): string {
	if (context === "platformEntry") return PLATFORM_ENTRY_KYC_DETAIL
	if (context === "applyEnp") return APPLY_ENP_KYC_DETAIL
	if (context === "booking") return bookingDetail(role)
	return meetingDetail(role)
}

function devRelaxesPlatformEntryKyc(): boolean {
	if (env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_IDENTITY === "true") {
		return true
	}
	return false
}

async function isGlobalIdentityVerified(userId: string): Promise<boolean> {
	const [row] = await db
		.select({
			identityStatus: globalProfileIdentityStatuses.identityStatus,
			kycBypass: globalProfileIdentityStatuses.kycBypass,
		})
		.from(users)
		.leftJoin(
			globalProfileIdentityStatuses,
			eq(globalProfileIdentityStatuses.globalProfileId, users.globalProfileId)
		)
		.where(eq(users.id, userId))
		.limit(1)

	return row?.identityStatus === "verified" || row?.kycBypass === true
}

/** Platform entry: verified on either ENP or client workspace profile. */
export async function assertPlatformEntryKycVerified(
	userId: string,
	platformId?: string
): Promise<{ ok: true } | { ok: false; detail: string }> {
	if (devRelaxesPlatformEntryKyc()) return { ok: true }
	if (await isKycBypassed(userId)) return { ok: true }

	await expireIdentityIfNeeded(userId)

	const [enp] = await db
		.select()
		.from(enpProfiles)
		.where(
			platformId
				? and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, platformId))
				: eq(enpProfiles.userId, userId)
		)
		.limit(1)
	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(
			platformId
				? and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, platformId))
				: eq(clientProfiles.userId, userId)
		)
		.limit(1)

	if (enp?.identityStatus === "verified" || client?.identityStatus === "verified") {
		return { ok: true }
	}
	if (await isGlobalIdentityVerified(userId)) return { ok: true }

	return { ok: false, detail: PLATFORM_ENTRY_KYC_DETAIL }
}

/** @param context Defaults to meeting-style copy. Use `"booking"` for appointment.create; `"applyEnp"` for bootstrapRole. */
export async function assertProfileKycVerified(
	userId: string,
	role: ProfileKycRole,
	context: ProfileKycContext = "meeting",
	platformId?: string
): Promise<{ ok: true } | { ok: false; detail: string }> {
	if (env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_IDENTITY === "true") {
		return { ok: true }
	}
	if (
		env.NODE_ENV === "development" &&
		env.SESSION_DEV_RELAX_CLIENT_HYPERVERGE === "true" &&
		role === "client"
	) {
		return { ok: true }
	}
	if (await isKycBypassed(userId)) return { ok: true }

	await expireIdentityIfNeeded(userId)

	const detail = detailForContext(role, context)

	if (role === "enp") {
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(
				platformId
					? and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, platformId))
					: eq(enpProfiles.userId, userId)
			)
			.limit(1)
		if (!enp) return { ok: false, detail: "ENP profile is required." }
		if (enp.identityStatus !== "verified" && !(await isGlobalIdentityVerified(userId))) {
			return { ok: false, detail }
		}
		return { ok: true }
	}

	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(
			platformId
				? and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, platformId))
				: eq(clientProfiles.userId, userId)
		)
		.limit(1)
	if (!client) return { ok: false, detail: "Client profile is required." }
	if (client.identityStatus !== "verified" && !(await isGlobalIdentityVerified(userId))) {
		return { ok: false, detail }
	}
	return { ok: true }
}
