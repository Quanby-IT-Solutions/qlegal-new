import { ORPCError } from "@orpc/server"
import { and, eq } from "drizzle-orm"

import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** True when this user is an ENP in a firm owned by a `sub_org_admin`. */
export async function isFirmEnpManagedBySubOrgAdmin(userId: string): Promise<boolean> {
	const id = userId.trim()
	if (!id) return false
	const [row] = await db
		.select({ ownerRole: users.platformRole })
		.from(enpProfiles)
		.innerJoin(subOrgs, eq(enpProfiles.subOrgId, subOrgs.id))
		.innerJoin(users, eq(subOrgs.ownerId, users.id))
		.where(and(eq(enpProfiles.userId, id), eq(subOrgs.kind, "firm")))
		.limit(1)
	return row?.ownerRole === "sub_org_admin"
}

export const FIRM_ENP_SELF_PURCHASE_MESSAGE =
	"Request tokens from your sub-organization admin. Firm ENPs cannot buy tokens directly."

export async function assertFirmEnpCannotSelfPurchase(userId: string): Promise<void> {
	if (await isFirmEnpManagedBySubOrgAdmin(userId)) {
		throw new ORPCError("BAD_REQUEST", { message: FIRM_ENP_SELF_PURCHASE_MESSAGE })
	}
}
