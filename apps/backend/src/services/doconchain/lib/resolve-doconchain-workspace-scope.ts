import { and, eq, isNull, sql } from "drizzle-orm"

import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import type { ActiveWorkspace } from "@/common/session/qlegal-session.types"
import { resolveUserWorkspace } from "@/common/session/resolve-user-workspace"

/**
 * QLegal firm sub-org id to use for DocOnChain firm credentials / join, or null when
 * personal workspace should use parent DocOnChain branding (no firm logo).
 */
export async function resolveDoconchainFirmQlegalSubOrgId(args: {
	enpUserId: string
	/** Prefer session context when available; otherwise uses persisted active workspace. */
	activeContext?: ActiveWorkspace | null
}): Promise<string | null> {
	const workspace = await resolveUserWorkspace(
		args.enpUserId,
		args.activeContext === "personal" || args.activeContext === "firm"
			? args.activeContext
			: null
	)
	if (workspace.activeContext !== "firm") return null

	const { db } = await import("@/common/database/database.client")
	const [enp] = await db
		.select({
			subOrgId: enpProfiles.subOrgId,
			firmSubOrgId: enpProfiles.firmSubOrgId,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, args.enpUserId))
		.limit(1)
	if (!enp) return null

	const firmId = enp.firmSubOrgId?.trim() || null
	if (firmId) {
		const [firm] = await db
			.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
			.from(subOrgs)
			.where(eq(subOrgs.id, firmId))
			.limit(1)
		if (firm?.kind === "firm" && !firm.deletedAt) return firmId
	}

	// Legacy: ENP still sitting directly on a firm org as subOrgId
	const practiceId = enp.subOrgId?.trim()
	if (!practiceId) return null
	const [practice] = await db
		.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
		.from(subOrgs)
		.where(eq(subOrgs.id, practiceId))
		.limit(1)
	if (practice?.kind === "firm" && !practice.deletedAt) return practiceId
	return null
}

/** Resolve firm DC scope for an ENP email (token mint paths without userId). */
export async function resolveDoconchainFirmQlegalSubOrgIdForEmail(
	email: string,
	activeContext?: ActiveWorkspace | null
): Promise<string | null> {
	const normalized = email.trim().toLowerCase()
	if (!normalized) return null
	const { db } = await import("@/common/database/database.client")
	const [row] = await db
		.select({ id: users.id })
		.from(users)
		.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
		.limit(1)
	if (!row) return null
	return resolveDoconchainFirmQlegalSubOrgId({
		enpUserId: row.id,
		activeContext,
	})
}
