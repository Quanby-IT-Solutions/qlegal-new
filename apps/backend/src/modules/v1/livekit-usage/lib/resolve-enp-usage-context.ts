import { ORPCError } from "@orpc/server"
import type { UserSession } from "@thallesp/nestjs-better-auth"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

async function userHasEnpProfile(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ userId: enpProfiles.userId })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	return Boolean(row)
}

/**
 * ENP usage is attributed to `enp_profiles`. Prefer session role, but fall back to profile
 * lookup — mirrors registry access so OpenAPI/oRPC context gaps do not 403 certified ENPs.
 */
export async function resolveEnpUsageContext(
	session: UserSession,
	context: unknown,
	req: Request
): Promise<QlegalSessionContext> {
	const userId = session.user?.id
	if (!userId) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}

	const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null

	if (
		qlegal?.role === "admin" ||
		qlegal?.role === "super_admin" ||
		qlegal?.role === "sub_org_admin"
	) {
		throw new ORPCError("FORBIDDEN", { message: "ENP access required" })
	}
	if (qlegal?.role === "client") {
		throw new ORPCError("FORBIDDEN", { message: "ENP access required" })
	}
	if (qlegal?.role === "enp") {
		return qlegal
	}

	const hasEnp = await userHasEnpProfile(userId)
	if (!hasEnp) {
		throw new ORPCError("FORBIDDEN", { message: "ENP access required" })
	}

	return {
		userId,
		sessionId: qlegal?.sessionId ?? "unknown",
		role: "enp",
		subOrgIds: qlegal?.subOrgIds ?? [],
		complianceAuditAccess: qlegal?.complianceAuditAccess ?? false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

export function isAdminRole(role: QlegalSessionContext["role"] | undefined): boolean {
	return role === "admin" || role === "super_admin"
}
