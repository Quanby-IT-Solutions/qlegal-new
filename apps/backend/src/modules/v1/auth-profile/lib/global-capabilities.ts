import { eq } from "drizzle-orm"

import { globalProfileEnpStatuses, globalProfileIdentityStatuses, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type GlobalIdentityStatus = "unverified" | "pending" | "verified" | "failed"
export type GlobalEnpStatus = "none" | "active" | "pending" | "suspended" | "revoked"

export type GlobalCapabilities = {
	identityStatus: GlobalIdentityStatus
	enpStatus: GlobalEnpStatus
	kycBypass: boolean
	livenessBypass: boolean
}

export async function resolveGlobalCapabilities(userId: string): Promise<GlobalCapabilities> {
	const [row] = await db
		.select({
			identityStatus: globalProfileIdentityStatuses.identityStatus,
			enpStatus: globalProfileEnpStatuses.status,
			kycBypass: globalProfileIdentityStatuses.kycBypass,
			livenessBypass: globalProfileIdentityStatuses.livenessBypass,
		})
		.from(users)
		.leftJoin(
			globalProfileIdentityStatuses,
			eq(globalProfileIdentityStatuses.globalProfileId, users.globalProfileId)
		)
		.leftJoin(
			globalProfileEnpStatuses,
			eq(globalProfileEnpStatuses.globalProfileId, users.globalProfileId)
		)
		.where(eq(users.id, userId))
		.limit(1)

	const kycBypass = row?.kycBypass === true
	return {
		identityStatus: kycBypass ? "verified" : (row?.identityStatus ?? "unverified"),
		enpStatus: row?.enpStatus ?? "none",
		kycBypass,
		livenessBypass: row?.livenessBypass === true,
	}
}
