import { BadRequestException } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type EnpAssignmentStrategy = "designated" | "round_robin" | "open_pool"

export async function assertCertifiedEnpInSubOrg(
	enpUserId: string,
	subOrgId: string
): Promise<void> {
	const [enp] = await db
		.select({ userId: enpProfiles.userId })
		.from(enpProfiles)
		.innerJoin(users, eq(enpProfiles.userId, users.id))
		.where(
			and(
				eq(enpProfiles.userId, enpUserId),
				eq(enpProfiles.subOrgId, subOrgId),
				eq(enpProfiles.certificateStatus, "certified"),
				isNull(users.deletedAt)
			)
		)
		.limit(1)
	if (!enp) {
		throw new BadRequestException("Selected notary is not a certified ENP in this organization")
	}
}

export async function resolveDesignatedEnp(args: {
	subOrgId: string
	strategy: EnpAssignmentStrategy
	defaultEnpUserId: string | null
	tokenOverrideEnpUserId: string | null
}): Promise<string> {
	if (args.strategy !== "designated") {
		throw new BadRequestException("Only designated ENP assignment is supported")
	}

	const enpUserId = args.tokenOverrideEnpUserId ?? args.defaultEnpUserId
	if (!enpUserId) {
		throw new BadRequestException("No ENP configured for this intake workflow")
	}

	await assertCertifiedEnpInSubOrg(enpUserId, args.subOrgId)
	return enpUserId
}
