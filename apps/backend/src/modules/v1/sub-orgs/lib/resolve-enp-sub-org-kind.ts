import { and, eq, isNull } from "drizzle-orm"

import { enpProfiles, subOrgs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Resolve ENP firm kind for validating queued_1to1 admission.
 * Firm membership lives on `firm_sub_org_id`; `sub_org_id` is the personal workspace
 * (or a firm only for legacy pre-migration ENPs).
 */
export async function resolveEnpSubOrgKind(enpUserId: string): Promise<"personal" | "firm" | null> {
	const [enp] = await db
		.select({ subOrgId: enpProfiles.subOrgId, firmSubOrgId: enpProfiles.firmSubOrgId })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	if (!enp) return null

	const candidateIds = [enp.firmSubOrgId, enp.subOrgId].filter((id): id is string => Boolean(id))
	let hasPersonal = false
	for (const id of candidateIds) {
		const [org] = await db
			.select({ kind: subOrgs.kind })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, id), isNull(subOrgs.deletedAt)))
			.limit(1)
		if (org?.kind === "firm") return "firm"
		if (org) hasPersonal = true
	}
	return hasPersonal ? "personal" : null
}
