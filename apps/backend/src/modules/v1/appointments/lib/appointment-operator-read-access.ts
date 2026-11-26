import type { QlegalRole, QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"

/** Roles that already see postpaid Qredit usage reports and may open linked appointments read-only. */
const PLATFORM_USAGE_VIEWER_ROLES: ReadonlySet<QlegalRole> = new Set([
	"admin",
	"super_admin",
	"accounting",
])

type OperatorCtx = Pick<QlegalSessionContext, "role" | "subOrgIds" | "adminSubOrgIds">

type AppointmentFirmScope = {
	enpUserId: string
	workspaceSubOrgId: string | null
}

/**
 * Firm Qredits / ENP Qredit usage link to `/appointments/{id}`.
 * Those viewers are not session participants — allow read-only get/list for them.
 */
export async function canViewAppointmentAsUsageOperator(
	ctx: OperatorCtx,
	row: AppointmentFirmScope,
	resolveEnpFirmId: (enpUserId: string) => Promise<string | null> = firmSubOrgIdForEnpUser
): Promise<boolean> {
	if (PLATFORM_USAGE_VIEWER_ROLES.has(ctx.role)) return true
	if (ctx.role !== "sub_org_admin") return false

	// T-014 H1: admin scope is owned orgs + descendants, never a joined client/ENP firm.
	const scope = ctx.adminSubOrgIds ?? []
	if (row.workspaceSubOrgId && scope.includes(row.workspaceSubOrgId)) return true

	const enpFirmId = await resolveEnpFirmId(row.enpUserId)
	return Boolean(enpFirmId && scope.includes(enpFirmId))
}
