import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

/**
 * T-014 H1: tenant admin scope. A sub_org_admin manages only the orgs they own and their
 * descendants (`adminSubOrgIds`), never their active workspace or a firm they joined as a client
 * or ENP (those stay in `subOrgIds` for workspace features). Other roles return null (callers
 * gate them by route role).
 */
export function tenantSubOrgIds(ctx: QlegalSessionContext | null | undefined): string[] | null {
	if (ctx?.role === "sub_org_admin") return ctx.adminSubOrgIds ?? []
	return null
}

/** Enterprise modules' name for the same scope as `tenantSubOrgIds`. */
export const enterpriseAdminSubOrgIds = tenantSubOrgIds
