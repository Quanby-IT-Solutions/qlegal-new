import { eq } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** True when a super admin has flagged this account to skip eKYC (`users.kyc_bypass`). Does not skip daily/session liveness. */
export async function isKycBypassed(userId: string): Promise<boolean> {
	try {
		const [row] = await db
			.select({ kycBypass: users.kycBypass })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return row?.kycBypass === true
	} catch {
		return false
	}
}
