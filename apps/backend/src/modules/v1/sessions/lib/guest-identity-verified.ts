import { and, eq } from "drizzle-orm"

import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { isKycBypassed } from "@/modules/v1/auth-profile/lib/kyc-bypass"

type ProfileIdentity = { identityStatus: string | null } | undefined

/** Verified on either the ENP or the client workspace profile. */
export function isProfileIdentityVerified(enp: ProfileIdentity, client: ProfileIdentity): boolean {
	return enp?.identityStatus === "verified" || client?.identityStatus === "verified"
}

/** The user finished HyperVerge eKYC (a `success` transaction is on file). */
export async function hasSuccessfulHypervergeKyc(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: hypervergeTransactions.id })
		.from(hypervergeTransactions)
		.where(
			and(eq(hypervergeTransactions.userId, userId), eq(hypervergeTransactions.status, "success"))
		)
		.limit(1)
	return !!row
}

/**
 * Identity rule for meeting guests, shared by the lobby gate and session liveness:
 * a successful HyperVerge transaction, a super-admin `kyc_bypass`, or a verified profile.
 */
export async function isGuestIdentityVerified(userId: string): Promise<boolean> {
	if (await hasSuccessfulHypervergeKyc(userId)) return true
	if (await isKycBypassed(userId)) return true

	await expireIdentityIfNeeded(userId)
	const [enp] = await db
		.select({ identityStatus: enpProfiles.identityStatus })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	const [client] = await db
		.select({ identityStatus: clientProfiles.identityStatus })
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	return isProfileIdentityVerified(enp, client)
}
