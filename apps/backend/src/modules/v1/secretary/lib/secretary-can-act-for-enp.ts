import { and, eq, isNull } from "drizzle-orm"

import { enpProfiles, secretarySubOrgMemberships, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { enpInSecretaryOrg } from "./enp-in-secretary-org"

export async function secretaryCanActForEnp(
	secretaryUserId: string,
	enpUserId: string
): Promise<boolean> {
	const secretaryId = secretaryUserId.trim()
	const enpId = enpUserId.trim()
	if (!secretaryId || !enpId) return false

	const [row] = await db
		.select({ enpUserId: enpProfiles.userId })
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryId),
				eq(enpProfiles.userId, enpId),
				isNull(users.deletedAt)
			)
		)
		.limit(1)

	return Boolean(row)
}
