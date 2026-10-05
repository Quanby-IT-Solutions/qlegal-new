import { ORPCError } from "@orpc/server"
import { and, eq, isNull, type SQL } from "drizzle-orm"

import { subOrgs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export function platformEquals<TColumn>(column: TColumn, platformId: string): SQL {
	return eq(column as Parameters<typeof eq>[0], platformId)
}

export async function assertSubOrgInPlatform(
	subOrgId: string,
	platformId: string
): Promise<void> {
	const [row] = await db
		.select({ id: subOrgs.id })
		.from(subOrgs)
		.where(and(eq(subOrgs.id, subOrgId), eq(subOrgs.platformId, platformId), isNull(subOrgs.deletedAt)))
		.limit(1)

	if (!row) {
		throw new ORPCError("FORBIDDEN", {
			message: "You cannot access this workspace on the active platform.",
		})
	}
}
