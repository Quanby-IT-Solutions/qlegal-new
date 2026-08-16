import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

export function tenantSubOrgIds(ctx: QlegalSessionContext | null | undefined): string[] | null {
	if (ctx?.role === "sub_org_admin") return ctx.subOrgIds
	return null
}
