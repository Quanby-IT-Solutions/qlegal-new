import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"

/**
 * T-014: a sub-org's member list (names + emails) is for its admins (owned orgs + descendants)
 * and platform admins only. Membership alone (a QR-joined client, a firm ENP, a secretary) is
 * not enough; no client/ENP screen reads this list.
 */
export function canListSubOrgMembers(
	ctx: Pick<QlegalSessionContext, "role" | "adminSubOrgIds"> | null | undefined,
	subOrgId: string
): boolean {
	if (!ctx) return false
	if (ctx.role === "admin" || ctx.role === "super_admin") return true
	if (ctx.role === "sub_org_admin") {
		return (tenantSubOrgIds(ctx as QlegalSessionContext) ?? []).includes(subOrgId)
	}
	return false
}
