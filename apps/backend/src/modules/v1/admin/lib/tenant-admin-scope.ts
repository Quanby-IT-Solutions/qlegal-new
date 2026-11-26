import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

export function tenantSubOrgIds(ctx: QlegalSessionContext | null | undefined): string[] | null {
	if (ctx?.role === "sub_org_admin") return ctx.subOrgIds
	return null
}

/**
 * T-014 H1: enterprise admin scope. A sub_org_admin manages only the orgs they own and their
 * descendants (`adminSubOrgIds`), never their active workspace or a firm they joined as a client.
 * Other roles return null (callers gate them by route role).
 */
export function enterpriseAdminSubOrgIds(
	ctx: QlegalSessionContext | null | undefined
): string[] | null {
	if (ctx?.role === "sub_org_admin") return ctx.adminSubOrgIds ?? []
	return null
}
