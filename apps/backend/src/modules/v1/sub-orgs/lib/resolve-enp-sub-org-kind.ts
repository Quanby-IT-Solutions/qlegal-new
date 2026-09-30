import { enpProfiles, subOrgs } from "@repo/db/schema"
import { eq } from "drizzle-orm"

import { db } from "@/common/database/database.client"

/** Resolve ENP firm kind for validating queued_1to1 admission. */
export async function resolveEnpSubOrgKind(
	enpUserId: string
): Promise<"personal" | "firm" | null> {
	const [row] = await db
		.select({ kind: subOrgs.kind })
		.from(enpProfiles)
		.leftJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	if (!row?.kind) return null
	return row.kind === "firm" ? "firm" : "personal"
}
