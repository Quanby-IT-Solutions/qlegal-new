import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	enterpriseIntakeSubmissions,
	fileObjects,
	subOrgs,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export const FIRM_PAIRING_MESSAGE =
	"Notarization for this law firm is limited to the firm's notaries and invited clients. Ask the firm admin for an invite."

export const FIRM_OPEN_POOL_MESSAGE =
	"Clients of this law firm must send documents to one of the firm's notaries."

export type FirmBrandingDto = {
	subOrgId: string
	name: string
	primaryColor: string | null
	accentColor: string | null
	logoUrl: string | null
	dashboardHeadline: string | null
	dashboardTagline: string | null
}

export function evaluateFirmPairing(
	clientFirmId: string | null,
	enpFirmId: string | null
): "ok" | "mismatch" {
	if (!clientFirmId && !enpFirmId) return "ok"
	if (clientFirmId && enpFirmId && clientFirmId === enpFirmId) return "ok"
	return "mismatch"
}

export function firmLogoUrl(fileObjectId: string | null | undefined): string | null {
	const id = fileObjectId?.trim()
	if (!id) return null
	/** Public path — join pages and guests can load firm logos without a session. */
	return `/v1/org-logos/${id}`
}

export async function firmSubOrgIdForEnpUser(enpUserId: string): Promise<string | null> {
	const id = enpUserId.trim()
	if (!id) return null
	const [row] = await db
		.select({
			subOrgId: enpProfiles.subOrgId,
			firmSubOrgId: enpProfiles.firmSubOrgId,
			kind: subOrgs.kind,
			deletedAt: subOrgs.deletedAt,
		})
		.from(enpProfiles)
		.innerJoin(subOrgs, eq(enpProfiles.subOrgId, subOrgs.id))
		.where(eq(enpProfiles.userId, id))
		.limit(1)
	if (!row) return null
	if (row.firmSubOrgId) {
		const [firm] = await db
			.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
			.from(subOrgs)
			.where(eq(subOrgs.id, row.firmSubOrgId))
			.limit(1)
		if (firm?.kind === "firm" && !firm.deletedAt) return row.firmSubOrgId
	}
	// Legacy: ENP still sitting directly on the firm org
	if (row.kind === "firm" && !row.deletedAt) return row.subOrgId
	return null
}

/** Firm membership: `firmSubOrgId` (current) or legacy firm id in `subOrgId`. */
export function enpInFirm(firmId: string) {
	return or(eq(enpProfiles.firmSubOrgId, firmId), eq(enpProfiles.subOrgId, firmId))!
}

/** Same as {@link enpInFirm} for a list of firm ids. */
export function enpInAnyFirm(firmIds: string[]) {
	if (firmIds.length === 0) return sql`false`
	return or(inArray(enpProfiles.firmSubOrgId, firmIds), inArray(enpProfiles.subOrgId, firmIds))!
}

export async function firmSubOrgIdForClientUser(clientUserId: string): Promise<string | null> {
	const id = clientUserId.trim()
	if (!id) return null
	const [row] = await db
		.select({
			firmSubOrgId: clientProfiles.firmSubOrgId,
			kind: subOrgs.kind,
			deletedAt: subOrgs.deletedAt,
		})
		.from(clientProfiles)
		.leftJoin(subOrgs, eq(clientProfiles.firmSubOrgId, subOrgs.id))
		.where(eq(clientProfiles.userId, id))
		.limit(1)
	if (!row?.firmSubOrgId || row.kind !== "firm" || row.deletedAt) return null
	return row.firmSubOrgId
}

export async function firmSubOrgIdForOwner(userId: string): Promise<string | null> {
	const id = userId.trim()
	if (!id) return null
	const [row] = await db
		.select({ id: subOrgs.id })
		.from(subOrgs)
		.where(and(eq(subOrgs.ownerId, id), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
		.orderBy(sql`char_length(coalesce(${subOrgs.path}, '/' || ${subOrgs.id}))`)
		.limit(1)
	return row?.id ?? null
}

/** Prefer client membership, then ENP membership, then an owned firm — same order as profile branding. */
export function pickDirectoryViewerFirmId(
	clientFirmId: string | null,
	enpFirmId: string | null,
	ownedFirmId: string | null
): string | null {
	return clientFirmId ?? enpFirmId ?? ownedFirmId
}

/** Firm id for notary directory search — only when viewer is in firm workspace. */
export async function firmSubOrgIdForDirectoryViewer(
	userId: string,
	activeContext?: "personal" | "firm" | null
): Promise<string | null> {
	const id = userId.trim()
	if (!id) return null
	const { resolveUserWorkspace, effectiveFirmIdForWorkspace } =
		await import("@/common/session/resolve-user-workspace")
	const workspace = await resolveUserWorkspace(
		id,
		activeContext === "personal" || activeContext === "firm" ? activeContext : null
	)
	const firmFromWorkspace = effectiveFirmIdForWorkspace(workspace)
	if (firmFromWorkspace) return firmFromWorkspace
	if (workspace.activeContext !== "firm") return null
	return firmSubOrgIdForOwner(id)
}

/** True while an enterprise intake case links this client to the assigned firm ENP (no firm membership). */
export async function hasActiveEnterpriseIntakeEngagement(
	clientUserId: string,
	enpUserId: string
): Promise<boolean> {
	const clientId = clientUserId.trim()
	const enpId = enpUserId.trim()
	if (!clientId || !enpId) return false

	const [row] = await db
		.select({ id: enterpriseIntakeSubmissions.id })
		.from(enterpriseIntakeSubmissions)
		.where(
			and(
				eq(enterpriseIntakeSubmissions.clientUserId, clientId),
				eq(enterpriseIntakeSubmissions.assignedEnpUserId, enpId),
				ne(enterpriseIntakeSubmissions.status, "failed"),
				ne(enterpriseIntakeSubmissions.status, "completed")
			)
		)
		.limit(1)

	return Boolean(row)
}

/** True when the sub-org is an active firm workspace (not personal / deleted). */
async function isFirmWorkspaceSubOrgId(
	workspaceSubOrgId: string | null | undefined
): Promise<boolean> {
	const id = workspaceSubOrgId?.trim()
	if (!id) return false
	const [row] = await db
		.select({ kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
		.from(subOrgs)
		.where(eq(subOrgs.id, id))
		.limit(1)
	return row?.kind === "firm" && !row.deletedAt
}

/**
 * Pairing uses the client's *active* workspace firm (not always-on membership).
 * ENP firm membership only applies when the job itself is firm-scoped
 * (`jobWorkspaceSubOrgId` is a firm), or when booking in firm context without a job yet.
 * Pass `clientActiveContext` / `jobWorkspaceSubOrgId` from the session when available.
 */
export async function assertSameFirmOrIndependent(
	clientUserId: string,
	enpUserId: string,
	opts?: {
		clientActiveContext?: "personal" | "firm" | null
		jobWorkspaceSubOrgId?: string | null
	}
): Promise<void> {
	const { resolveUserWorkspace, effectiveFirmIdForWorkspace } =
		await import("@/common/session/resolve-user-workspace")
	const clientWorkspace = await resolveUserWorkspace(
		clientUserId,
		opts?.clientActiveContext === "personal" || opts?.clientActiveContext === "firm"
			? opts.clientActiveContext
			: null
	)
	const clientFirmId = effectiveFirmIdForWorkspace(clientWorkspace)

	let enpFirmId = await firmSubOrgIdForEnpUser(enpUserId)
	const jobWs = opts?.jobWorkspaceSubOrgId
	if (jobWs !== undefined) {
		// Appointment/review workspace is the source of truth for the job.
		if (!(await isFirmWorkspaceSubOrgId(jobWs))) {
			enpFirmId = null
		}
	} else if (opts?.clientActiveContext === "personal") {
		// Booking/create before a job workspace exists — personal client → independent ENP.
		enpFirmId = null
	}

	if (evaluateFirmPairing(clientFirmId, enpFirmId) === "ok") return

	if (
		!clientFirmId &&
		enpFirmId &&
		(await hasActiveEnterpriseIntakeEngagement(clientUserId, enpUserId))
	) {
		return
	}

	const { ORPCError } = await import("@orpc/server")
	throw new ORPCError("FORBIDDEN", { message: FIRM_PAIRING_MESSAGE })
}

export async function loadFirmBranding(
	subOrgId: string | null | undefined
): Promise<FirmBrandingDto | null> {
	const id = subOrgId?.trim()
	if (!id) return null
	const [row] = await db
		.select({
			id: subOrgs.id,
			name: subOrgs.name,
			kind: subOrgs.kind,
			deletedAt: subOrgs.deletedAt,
			primaryColor: subOrgs.primaryColor,
			accentColor: subOrgs.accentColor,
			logoFileObjectId: subOrgs.logoFileObjectId,
			logoDeletedAt: fileObjects.deletedAt,
			dashboardHeadline: subOrgs.dashboardHeadline,
			dashboardTagline: subOrgs.dashboardTagline,
		})
		.from(subOrgs)
		.leftJoin(fileObjects, eq(fileObjects.id, subOrgs.logoFileObjectId))
		.where(eq(subOrgs.id, id))
		.limit(1)
	if (!row || row.kind !== "firm" || row.deletedAt) return null
	return {
		subOrgId: row.id,
		name: row.name,
		primaryColor: row.primaryColor,
		accentColor: row.accentColor,
		logoUrl: row.logoDeletedAt ? null : firmLogoUrl(row.logoFileObjectId),
		dashboardHeadline: row.dashboardHeadline?.trim() || null,
		dashboardTagline: row.dashboardTagline?.trim() || null,
	}
}
