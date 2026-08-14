import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import { clientProfiles, enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	CLIENT_ENA_DM_FORBIDDEN_MESSAGE,
	isClientEnaDmPair,
	type DmParticipantKind,
} from "./client-ena-dm"

export type { DmParticipantKind }
export { CLIENT_ENA_DM_FORBIDDEN_MESSAGE, isClientEnaDmPair }

function isEnaPlatformRole(
	platformRole: (typeof users.$inferSelect)["platformRole"] | null | undefined
): boolean {
	// ENA / notarial admin only — not Quanby tech (super_admin).
	return platformRole === "admin" || platformRole === "sub_org_admin"
}

export async function resolveDmParticipantKind(userId: string): Promise<DmParticipantKind> {
	const [user] = await db
		.select({
			platformRole: users.platformRole,
			hasClientProfile: clientProfiles.userId,
			hasEnpProfile: enpProfiles.userId,
		})
		.from(users)
		.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(and(eq(users.id, userId), isNull(users.deletedAt)))
		.limit(1)

	if (!user) return "other"
	if (user.platformRole === "super_admin") return "tech"
	if (isEnaPlatformRole(user.platformRole)) return "ena"
	// Any ENP profile (including mid-certification) may message ENA; pure clients may not.
	if (user.hasEnpProfile) return "enp"
	if (user.hasClientProfile) return "client"
	return "other"
}

/** Throws when a client and ENA would message each other. */
export async function assertClientEnaDmAllowed(userIdA: string, userIdB: string): Promise<void> {
	const [kindA, kindB] = await Promise.all([
		resolveDmParticipantKind(userIdA),
		resolveDmParticipantKind(userIdB),
	])
	if (isClientEnaDmPair(kindA, kindB)) {
		throw new ORPCError("FORBIDDEN", { message: CLIENT_ENA_DM_FORBIDDEN_MESSAGE })
	}
}
