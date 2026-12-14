import { eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { isKycBypassed } from "@/modules/v1/auth-profile/lib/kyc-bypass"
import { isIdentityVerificationStillEffective } from "@/modules/v1/auth-profile/lib/sync-enp-identity-from-client"

/** Mirrors the web gate (terms-platform-entry-gate.ts); maxwell is an admin role too (T-008 D4). */
const PLATFORM_ENTRY_KYC_EXEMPT_ROLES = new Set([
	"admin",
	"super_admin",
	"maxwell",
	"sub_org_admin",
	"secretary",
	"warehouse",
	"accounting",
	"sales",
])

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

/** Platform entry: verified on either ENP or client workspace profile. */
export async function assertPlatformEntryKycVerified(
	userId: string
): Promise<{ ok: true } | { ok: false; detail: string }> {
	if (devRelaxesPlatformEntryKyc()) return { ok: true }
	if (await isKycBypassed(userId)) return { ok: true }

	const [user] = await db
		.select({ platformRole: users.platformRole })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	if (user && PLATFORM_ENTRY_KYC_EXEMPT_ROLES.has(user.platformRole)) return { ok: true }

	await expireIdentityIfNeeded(userId)

	const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)

	if (enp?.identityStatus === "verified" || client?.identityStatus === "verified") {
		return { ok: true }
	}

	return { ok: false, detail: PLATFORM_ENTRY_KYC_DETAIL }
}

/** @param context Defaults to meeting-style copy. Use `"booking"` for appointment.create; `"applyEnp"` for bootstrapRole. */
export async function assertProfileKycVerified(
	userId: string,
	role: ProfileKycRole,
	context: ProfileKycContext = "meeting"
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
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) return { ok: false, detail: "ENP profile is required." }
		if (enp.identityStatus !== "verified") return { ok: false, detail }
		return { ok: true }
	}

	const [client] = await db
		.select()
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	if (!client) return { ok: false, detail: "Client profile is required." }
	if (client.identityStatus === "verified") return { ok: true }

	// ENPs verify on the ENP workspace row; when they book/join as principal (client slot),
	// a still-valid ENP identity is the same HyperVerge check. applyEnp still requires client.
	if (context === "meeting" || context === "booking") {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (enp && isIdentityVerificationStillEffective(enp)) return { ok: true }
	}

	return { ok: false, detail }
}
