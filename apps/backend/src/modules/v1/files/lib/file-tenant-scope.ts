import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"

/**
 * T-014: the sub-orgs whose files a caller may open or delete by id without being the uploader or
 * a party to the file's job. Platform admins keep their session scope; a firm admin gets the
 * admin scope (owned orgs + descendants); anyone else only orgs they own (their personal org).
 * Plain membership (a QR-joined client's firm workspace, a secretary assignment, a firm ENP's
 * firm) is never enough.
 */
export function fileTenantScope(
	ctx: Pick<QlegalSessionContext, "role" | "subOrgIds" | "adminSubOrgIds">
): string[] {
	if (ctx.role === "admin" || ctx.role === "super_admin") return ctx.subOrgIds
	if (ctx.role === "sub_org_admin") return tenantSubOrgIds(ctx as QlegalSessionContext) ?? []
	return ctx.adminSubOrgIds ?? []
}
