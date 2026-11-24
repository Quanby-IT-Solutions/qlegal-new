import { randomUUID } from "node:crypto"
import { and, asc, eq, isNull, ne, or } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	secretarySubOrgMemberships,
	sessions,
	subOrgs,
	users,
	userWorkspacePresence,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { workspacePresenceIdToClearOnSwitch } from "@/modules/v1/events/lib/enp-presence"
import { firmSubOrgIdForOwner } from "@/modules/v1/sub-orgs/lib/firm-scope"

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

async function loadFirmName(firmSubOrgId: string): Promise<string | null> {
	const [row] = await db
		.select({ name: subOrgs.name, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
		.from(subOrgs)
		.where(eq(subOrgs.id, firmSubOrgId))
		.limit(1)
	if (!row || row.kind !== "firm" || row.deletedAt) return null
	return row.name
}

/** Earliest active firm membership for a secretary (secretaries are firm-scoped via memberships). */
async function firmFromSecretaryMembership(
	secretaryUserId: string
): Promise<WorkspaceFirmInfo | null> {
	const [row] = await db
		.select({
			subOrgId: secretarySubOrgMemberships.subOrgId,
			name: subOrgs.name,
		})
		.from(secretarySubOrgMemberships)
		.innerJoin(subOrgs, eq(subOrgs.id, secretarySubOrgMemberships.subOrgId))
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
				eq(subOrgs.kind, "firm"),
				isNull(subOrgs.deletedAt)
			)
		)
		.orderBy(asc(secretarySubOrgMemberships.createdAt))
		.limit(1)
	if (!row) return null
	return { subOrgId: row.subOrgId, name: row.name }
}

/**
 * Ensure the client has a personal sub-org (creates one if missing).
 * Reuses an existing ENP personal org when present so dual-role users share one workspace.
 */
export async function ensureClientPersonalSubOrgId(userId: string): Promise<string> {
	const [client] = await db
		.select({
			subOrgId: clientProfiles.subOrgId,
			firstName: clientProfiles.firstName,
			lastName: clientProfiles.lastName,
		})
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)

	if (client?.subOrgId) {
		const [org] = await db
			.select({ id: subOrgs.id, deletedAt: subOrgs.deletedAt })
			.from(subOrgs)
			.where(eq(subOrgs.id, client.subOrgId))
			.limit(1)
		if (org && !org.deletedAt) return org.id
	}

	const [enp] = await db
		.select({
			subOrgId: enpProfiles.subOrgId,
			firstName: enpProfiles.firstName,
			lastName: enpProfiles.lastName,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	if (enp?.subOrgId) {
		const [enpOrg] = await db
			.select({ id: subOrgs.id, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
			.from(subOrgs)
			.where(eq(subOrgs.id, enp.subOrgId))
			.limit(1)
		if (enpOrg && enpOrg.kind === "personal" && !enpOrg.deletedAt) {
			if (client) {
				await db
					.update(clientProfiles)
					.set({ subOrgId: enpOrg.id, updatedAt: new Date() })
					.where(eq(clientProfiles.userId, userId))
			}
			return enpOrg.id
		}
	}

	const [user] = await db
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)

	// A firm-only user (an enterprise ENP still on their firm org, a firm admin) lands in the
	// firm workspace only because no personal org exists yet. Background callers create one
	// (the shared free-Qredit pool needs it on an enterprise ENP's first cancellation charge),
	// and without pinning the preference that silently flipped the user to Personal mid-flow:
	// the firm appointments and reviews vanished and the shell lost the firm workspace.
	// An explicit switch to Personal still wins because switchUserWorkspace writes afterwards.
	await pinFirmWorkspaceBeforePersonalCreated(userId)

	const now = new Date()
	const personalId = randomUUID()
	const label = (user?.name?.trim() || "Personal") + " (Personal)"

	await db.insert(subOrgs).values({
		id: personalId,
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
			.where(eq(clientProfiles.userId, userId))
	} else {
		await db.insert(clientProfiles).values({
			userId,
			subOrgId: personalId,
			firstName: user?.name?.split(/\s+/)[0] || "User",
			middleName: "",
			lastName: user?.name?.split(/\s+/).slice(1).join(" ") || ".",
			createdAt: now,
			updatedAt: now,
		})
	}

	return personalId
}

/**
 * Keep a user who currently resolves to the firm workspace there once a personal org exists.
 * Sessions are pinned too: their stored preference overrides the user row.
 */
async function pinFirmWorkspaceBeforePersonalCreated(userId: string): Promise<void> {
	const current = await resolveUserWorkspace(userId)
	if (current.activeContext !== "firm" || current.personalSubOrgId) return
	const now = new Date()
	await db
		.update(users)
		.set({ activeWorkspace: "firm", updatedAt: now })
		.where(eq(users.id, userId))
	await db
		.update(sessions)
		.set({ activeWorkspace: "firm", updatedAt: now })
		.where(
			and(
				eq(sessions.userId, userId),
				or(isNull(sessions.activeWorkspace), ne(sessions.activeWorkspace, "firm"))
			)
		)
}

/**
 * Resolve Personal vs Firm workspace for a user (optionally preferring session override).
 */
export async function resolveUserWorkspace(
	userId: string,
	sessionActiveWorkspace?: ActiveWorkspace | null
): Promise<ResolvedWorkspace> {
	const [[user], [client], [enp]] = await Promise.all([
		db
			.select({ activeWorkspace: users.activeWorkspace, platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1),
		db
			.select({
				subOrgId: clientProfiles.subOrgId,
				firmSubOrgId: clientProfiles.firmSubOrgId,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1),
		db
			.select({
				subOrgId: enpProfiles.subOrgId,
				firmSubOrgId: enpProfiles.firmSubOrgId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1),
	])

	let personalSubOrgId: string | null = client?.subOrgId ?? null
	if (enp?.subOrgId) {
		const [enpOrg] = await db
			.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
			.from(subOrgs)
			.where(eq(subOrgs.id, enp.subOrgId))
			.limit(1)
		if (enpOrg?.kind === "personal" && !enpOrg.deletedAt) {
			personalSubOrgId = personalSubOrgId ?? enp.subOrgId
		}
	}

	const firmCandidate = client?.firmSubOrgId ?? enp?.firmSubOrgId ?? null
	let firm: WorkspaceFirmInfo | null = null
	if (firmCandidate) {
		const name = await loadFirmName(firmCandidate)
		if (name) firm = { subOrgId: firmCandidate, name }
	}

	// Legacy: ENP still sitting directly on a firm org (pre-migration)
	if (!firm && enp?.subOrgId) {
		const name = await loadFirmName(enp.subOrgId)
		if (name) firm = { subOrgId: enp.subOrgId, name }
	}

	// Firm admins get firm workspace from ownership (invite claim does not set membership).
	if (!firm && user?.platformRole === "sub_org_admin") {
		const ownedFirmId = await firmSubOrgIdForOwner(userId)
		if (ownedFirmId) {
			const name = await loadFirmName(ownedFirmId)
			if (name) firm = { subOrgId: ownedFirmId, name }
		}
	}

	// Secretaries belong to firms via secretary_sub_org_memberships, not client/ENP profiles.
	if (!firm && user?.platformRole === "secretary") {
		firm = await firmFromSecretaryMembership(userId)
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
