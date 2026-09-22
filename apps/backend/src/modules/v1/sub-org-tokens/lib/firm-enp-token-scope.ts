import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { ActiveWorkspace } from "@/common/session/qlegal-session.types"

async function ownerRoleForFirm(firmSubOrgId: string): Promise<string | null> {
	const [row] = await db
		.select({ ownerRole: users.platformRole, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
		.from(subOrgs)
		.innerJoin(users, eq(subOrgs.ownerId, users.id))
		.where(eq(subOrgs.id, firmSubOrgId))
		.limit(1)
	if (!row || row.kind !== "firm" || row.deletedAt) return null
	return row.ownerRole
}

/**
 * Firm sub-org id when this ENP is managed by a `sub_org_admin` firm.
 * Prefers `firmSubOrgId` (dual-membership); falls back to legacy firm-on-`subOrgId`.
 */
export async function managedFirmSubOrgIdForEnp(userId: string): Promise<string | null> {
	const id = userId.trim()
	if (!id) return null
	const [enp] = await db
		.select({
			subOrgId: enpProfiles.subOrgId,
			firmSubOrgId: enpProfiles.firmSubOrgId,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, id))
		.limit(1)
	if (!enp) return null

	if (enp.firmSubOrgId) {
		const role = await ownerRoleForFirm(enp.firmSubOrgId)
		if (role === "sub_org_admin") return enp.firmSubOrgId
	}

	// Legacy: ENP still sitting directly on the firm org
	const role = await ownerRoleForFirm(enp.subOrgId)
	if (role === "sub_org_admin") return enp.subOrgId
	return null
}

/** True when this user is an ENP in a firm owned by a `sub_org_admin`. */
export async function isFirmEnpManagedBySubOrgAdmin(userId: string): Promise<boolean> {
	return (await managedFirmSubOrgIdForEnp(userId)) !== null
}

export const FIRM_ENP_SELF_PURCHASE_MESSAGE =
	"Request tokens from your sub-organization admin. Firm ENPs cannot buy tokens directly."

/**
 * Blocks self-purchase only in firm workspace for admin-managed firm ENPs.
 * Personal workspace allows solo-style purchase.
 */
export async function assertFirmEnpCannotSelfPurchase(
	userId: string,
	activeContext?: ActiveWorkspace | null
): Promise<void> {
	if (activeContext !== "firm") return
	if (await isFirmEnpManagedBySubOrgAdmin(userId)) {
		throw new ORPCError("BAD_REQUEST", { message: FIRM_ENP_SELF_PURCHASE_MESSAGE })
	}
}
