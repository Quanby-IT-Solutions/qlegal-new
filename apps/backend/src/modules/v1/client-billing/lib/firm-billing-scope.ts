import { and, eq, inArray } from "drizzle-orm"
import { ORPCError } from "@orpc/server"

import { secretarySubOrgMemberships } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { getSecretaryKind } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

/**
 * Firm ids allowed to manage firm-shared billing arrangements.
 * - sub_org_admin: tenant firm ids from session
 * - secretary: only ENP-kind firm memberships (enterprise secretaries excluded)
 */
export async function firmBillingSubOrgIds(
	ctx: QlegalSessionContext | null | undefined
): Promise<string[] | null> {
	if (!ctx?.userId) return null
	if (ctx.role === "sub_org_admin") return tenantSubOrgIds(ctx)

	if (ctx.role === "secretary") {
		const kind = await getSecretaryKind(ctx.userId)
		if (kind !== "enp") return null
		const membershipIds = ctx.subOrgIds.filter(Boolean)
		if (membershipIds.length === 0) return null
		const rows = await db
			.select({ subOrgId: secretarySubOrgMemberships.subOrgId })
			.from(secretarySubOrgMemberships)
			.where(
				and(
					eq(secretarySubOrgMemberships.secretaryUserId, ctx.userId),
					eq(secretarySubOrgMemberships.kind, "enp"),
					inArray(secretarySubOrgMemberships.subOrgId, membershipIds)
				)
			)
		const ids = [...new Set(rows.map(row => row.subOrgId))]
		return ids.length > 0 ? ids : null
	}

	return null
}

export async function requireFirmBillingScope(
	ctx: QlegalSessionContext | null
): Promise<string> {
	if (!ctx?.userId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	const ids = await firmBillingSubOrgIds(ctx)
	if (!ids || ids.length === 0) {
		throw new ORPCError("FORBIDDEN", {
			message:
				ctx.role === "secretary"
					? "Only firm secretaries can manage billing arrangements for their firm."
					: "No sub-organization is assigned to this admin",
		})
	}
	const firmId = ids[0]
	if (!firmId || ids.length !== 1) {
		throw new ORPCError("FORBIDDEN", {
			message: "Billing arrangement management requires exactly one firm",
		})
	}
	return firmId
}
