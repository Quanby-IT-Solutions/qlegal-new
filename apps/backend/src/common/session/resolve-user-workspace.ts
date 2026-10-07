import { randomUUID } from "node:crypto"
import { and, eq, isNull, sql } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	sessions,
	subOrgs,
	users,
	userWorkspacePresence,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { workspacePresenceIdToClearOnSwitch } from "@/modules/v1/events/lib/enp-presence"

export type ActiveWorkspace = "personal" | "firm"

export type WorkspaceFirmInfo = {
	subOrgId: string
	name: string
}

export type ResolvedWorkspace = {
	activeContext: ActiveWorkspace
	activeSubOrgId: string | null
	personalSubOrgId: string | null
	firmSubOrgId: string | null
	availableContexts: {
		personal: boolean
		firm: WorkspaceFirmInfo | null
	}
}

async function loadFirmName(firmSubOrgId: string, platformId: string): Promise<string | null> {
	const [row] = await db
		.select({ name: subOrgs.name, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
		.from(subOrgs)
		.where(and(eq(subOrgs.id, firmSubOrgId), eq(subOrgs.platformId, platformId)))
		.limit(1)
	if (!row || row.kind !== "firm" || row.deletedAt) return null
	return row.name
}

/**
 * Ensure the client has a personal sub-org (creates one if missing).
 * Reuses an existing ENP personal org when present so dual-role users share one workspace.
 */
export async function ensureClientPersonalSubOrgId(
	userId: string,
	platformId?: string | null
): Promise<string> {
	const [user] = await db
		.select({ name: users.name, platformId: users.platformId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const profilePlatformId = platformId ?? user?.platformId ?? "qlegal"

	const [client] = await db
		.select({
			subOrgId: clientProfiles.subOrgId,
			firstName: clientProfiles.firstName,
			lastName: clientProfiles.lastName,
		})
		.from(clientProfiles)
		.where(and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId)))
		.limit(1)

	if (client?.subOrgId) {
		const [org] = await db
			.select({ id: subOrgs.id, deletedAt: subOrgs.deletedAt, platformId: subOrgs.platformId })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, client.subOrgId), eq(subOrgs.platformId, profilePlatformId)))
			.limit(1)
		if (org && !org.deletedAt && org.platformId === profilePlatformId) return org.id
	}

	const [enp] = await db
		.select({
			subOrgId: enpProfiles.subOrgId,
			firstName: enpProfiles.firstName,
			lastName: enpProfiles.lastName,
		})
		.from(enpProfiles)
		.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
		.limit(1)
	if (enp?.subOrgId) {
		const [enpOrg] = await db
			.select({
				id: subOrgs.id,
				kind: subOrgs.kind,
				deletedAt: subOrgs.deletedAt,
				platformId: subOrgs.platformId,
			})
			.from(subOrgs)
			.where(and(eq(subOrgs.id, enp.subOrgId), eq(subOrgs.platformId, profilePlatformId)))
			.limit(1)
		if (
			enpOrg &&
			enpOrg.kind === "personal" &&
			!enpOrg.deletedAt &&
			enpOrg.platformId === profilePlatformId
		) {
			if (client) {
				await db
					.update(clientProfiles)
					.set({ subOrgId: enpOrg.id, updatedAt: new Date() })
					.where(
						and(
							eq(clientProfiles.userId, userId),
							eq(clientProfiles.platformId, profilePlatformId)
						)
					)
			}
			return enpOrg.id
		}
	}

	const now = new Date()
	const personalId = randomUUID()
	const label = (user?.name?.trim() || "Personal") + " (Personal)"

	await db.insert(subOrgs).values({
		id: personalId,
		platformId: profilePlatformId,
		ownerId: userId,
		name: label,
		kind: "personal",
		createdAt: now,
		updatedAt: now,
	})

	if (client) {
		await db
			.update(clientProfiles)
			.set({ subOrgId: personalId, updatedAt: now })
			.where(and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId)))
	} else {
		const [resolvedClient] = await db
			.insert(clientProfiles)
			.values({
				platformId: profilePlatformId,
				userId,
				subOrgId: personalId,
				firstName: user?.name?.split(/\s+/)[0] || "User",
				middleName: "",
				lastName: user?.name?.split(/\s+/).slice(1).join(" ") || ".",
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: clientProfiles.userId,
				set: {
					platformId: profilePlatformId,
					subOrgId: sql`coalesce(${clientProfiles.subOrgId}, ${personalId})`,
					updatedAt: now,
				},
			})
			.returning({ subOrgId: clientProfiles.subOrgId })
		if (resolvedClient?.subOrgId) return resolvedClient.subOrgId
	}

	return personalId
}

/**
 * Resolve Personal vs Firm workspace for a user (optionally preferring session override).
 */
export async function resolveUserWorkspace(
	userId: string,
	sessionActiveWorkspace?: ActiveWorkspace | null,
	platformIdOverride?: string | null
): Promise<ResolvedWorkspace> {
	const [user] = await db
		.select({ activeWorkspace: users.activeWorkspace, platformId: users.platformId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const platformId = platformIdOverride ?? user?.platformId ?? "qlegal"

	const [[client], [enp]] = await Promise.all([
		db
			.select({
				subOrgId: clientProfiles.subOrgId,
				firmSubOrgId: clientProfiles.firmSubOrgId,
			})
			.from(clientProfiles)
			.where(and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, platformId)))
			.limit(1),
		db
			.select({
				subOrgId: enpProfiles.subOrgId,
				firmSubOrgId: enpProfiles.firmSubOrgId,
			})
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, platformId)))
			.limit(1),
	])

	let personalSubOrgId: string | null = null
	if (client?.subOrgId) {
		const [clientOrg] = await db
			.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt, platformId: subOrgs.platformId })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, client.subOrgId), eq(subOrgs.platformId, platformId)))
			.limit(1)
		if (clientOrg?.kind === "personal" && !clientOrg.deletedAt) {
			personalSubOrgId = client.subOrgId
		}
	}
	if (enp?.subOrgId) {
		const [enpOrg] = await db
			.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt, platformId: subOrgs.platformId })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, enp.subOrgId), eq(subOrgs.platformId, platformId)))
			.limit(1)
		if (enpOrg?.kind === "personal" && !enpOrg.deletedAt) {
			personalSubOrgId = personalSubOrgId ?? enp.subOrgId
		}
	}
	if (!personalSubOrgId) {
		personalSubOrgId = await ensureClientPersonalSubOrgId(userId, platformId)
	}

	const firmCandidate = client?.firmSubOrgId ?? enp?.firmSubOrgId ?? null
	let firm: WorkspaceFirmInfo | null = null
	if (firmCandidate) {
		const name = await loadFirmName(firmCandidate, platformId)
		if (name) firm = { subOrgId: firmCandidate, name }
	}

	// Legacy: ENP still sitting directly on a firm org (pre-migration)
	if (!firm && enp?.subOrgId) {
		const name = await loadFirmName(enp.subOrgId, platformId)
		if (name) firm = { subOrgId: enp.subOrgId, name }
	}

	const preferred =
		sessionActiveWorkspace === "personal" || sessionActiveWorkspace === "firm"
			? sessionActiveWorkspace
			: user?.activeWorkspace === "firm"
				? "firm"
				: "personal"

	let activeContext: ActiveWorkspace = preferred
	if (activeContext === "firm" && !firm) activeContext = "personal"
	if (activeContext === "personal" && !personalSubOrgId && firm) activeContext = "firm"

	const activeSubOrgId =
		activeContext === "firm" ? (firm?.subOrgId ?? null) : (personalSubOrgId ?? null)

	return {
		activeContext,
		activeSubOrgId,
		personalSubOrgId,
		firmSubOrgId: firm?.subOrgId ?? null,
		availableContexts: {
			personal: Boolean(personalSubOrgId) || !firm,
			firm,
		},
	}
}

export async function switchUserWorkspace(
	userId: string,
	sessionId: string,
	context: ActiveWorkspace
): Promise<ResolvedWorkspace> {
	const [sess] = await db
		.select({ activeWorkspace: sessions.activeWorkspace })
		.from(sessions)
		.where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
		.limit(1)
	const previous = await resolveUserWorkspace(
		userId,
		sess?.activeWorkspace === "personal" || sess?.activeWorkspace === "firm"
			? sess.activeWorkspace
			: null
	)

	if (context === "personal") {
		await ensureClientPersonalSubOrgId(userId)
	}

	const preview = await resolveUserWorkspace(userId, context)
	if (context === "firm" && !preview.availableContexts.firm) {
		const { ORPCError } = await import("@orpc/server")
		throw new ORPCError("BAD_REQUEST", {
			message: "You are not a member of a firm workspace.",
		})
	}
	if (context === "personal" && !preview.personalSubOrgId) {
		const { ORPCError } = await import("@orpc/server")
		throw new ORPCError("BAD_REQUEST", {
			message: "Personal workspace is not available.",
		})
	}

	const now = new Date()
	await db
		.update(users)
		.set({ activeWorkspace: context, updatedAt: now })
		.where(eq(users.id, userId))
	await db
		.update(sessions)
		.set({ activeWorkspace: context, updatedAt: now })
		.where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))

	const next = await resolveUserWorkspace(userId, context)
	const clearId = workspacePresenceIdToClearOnSwitch(previous.activeSubOrgId, next.activeSubOrgId)
	if (clearId) {
		await db
			.delete(userWorkspacePresence)
			.where(
				and(
					eq(userWorkspacePresence.userId, userId),
					eq(userWorkspacePresence.workspaceSubOrgId, clearId)
				)
			)
	}
	return next
}

/** Effective firm id for pairing/branding — null when user is in personal workspace. */
export function effectiveFirmIdForWorkspace(workspace: ResolvedWorkspace): string | null {
	return workspace.activeContext === "firm" ? workspace.firmSubOrgId : null
}
