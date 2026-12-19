import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	enterpriseIntakeSubmissions,
	fileObjects,
	sessions,
	subOrgs,
	users,
	type JobPairingBasis,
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

/**
 * T-014 pairing: OK when both are independent, the ENP is in the client's firm, or the ENP's
 * firm sits in the client firm's ENP pool (the firm and its active sub-enterprises, down only).
 */
export function evaluateEnterprisePairing(
	clientFirmId: string | null,
	enpFirmId: string | null,
	poolFirmIds: readonly string[]
): Exclude<JobPairingBasis, "intake"> | "mismatch" {
	if (!clientFirmId && !enpFirmId) return "independent"
	if (!clientFirmId || !enpFirmId) return "mismatch"
	if (clientFirmId === enpFirmId) return "same_firm"
	if (poolFirmIds.includes(enpFirmId)) return "enterprise_pool"
	return "mismatch"
}

type PoolNode = { id: string; path: string | null; status: string }

/**
 * Pure part of {@link enterprisePoolFirmIds}: the root firm plus every descendant that is not
 * suspended/archived and doesn't sit under a suspended/archived node.
 */
export function pruneEnterprisePool(root: PoolNode, descendants: PoolNode[]): string[] {
	const rootPath = root.path?.trim() || `/${root.id}`
	if (root.status !== "active") return [root.id]
	const blocked = descendants
		.filter(node => node.status !== "active")
		.map(node => node.path?.trim() || `/${node.id}`)
	const ids = [root.id]
	for (const node of descendants) {
		const path = node.path?.trim() || `/${node.id}`
		if (!path.startsWith(`${rootPath}/`)) continue
		if (node.status !== "active") continue
		if (blocked.some(b => path === b || path.startsWith(`${b}/`))) continue
		ids.push(node.id)
	}
	return ids
}

/**
 * ENP pool of a client firm (T-014 G1): the firm itself plus its active sub-enterprises.
 * Direction is down only, so a department's clients never get the company's ENPs.
 */
export async function enterprisePoolFirmIds(clientFirmId: string | null): Promise<string[]> {
	const id = clientFirmId?.trim()
	if (!id) return []
	const [root] = await db
		.select({ id: subOrgs.id, path: subOrgs.path, status: subOrgs.status })
		.from(subOrgs)
		.where(and(eq(subOrgs.id, id), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
		.limit(1)
	if (!root) return []
	const rootPath = root.path?.trim() || `/${root.id}`
	const descendants = await db
		.select({ id: subOrgs.id, path: subOrgs.path, status: subOrgs.status })
		.from(subOrgs)
		.where(
			and(
				sql`${subOrgs.path} like ${`${rootPath}/%`}`,
				eq(subOrgs.kind, "firm"),
				isNull(subOrgs.deletedAt)
			)
		)
	return pruneEnterprisePool(root, descendants)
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

/**
 * ENP firm upload: when a firm notary uploads for a plain client who belongs to no firm yet,
 * attach that client to the notary's firm so the job and the client share one workspace.
 * Staff/ENP accounts are skipped, and a client already in another firm is never moved.
 */
export async function attachClientToEnpFirmOnUpload(args: {
	clientUserId: string
	enpUserId: string
	firmSubOrgId: string
}): Promise<void> {
	const clientUserId = args.clientUserId.trim()
	if (!clientUserId || !args.firmSubOrgId) return

	const [who] = await db
		.select({ platformRole: users.platformRole, enpUserId: enpProfiles.userId })
		.from(users)
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(eq(users.id, clientUserId))
		.limit(1)
	if (!who || who.enpUserId || (who.platformRole && who.platformRole !== "none")) return

	const [client] = await db
		.select({ firmSubOrgId: clientProfiles.firmSubOrgId })
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, clientUserId))
		.limit(1)
	if (!client || client.firmSubOrgId) return

	const now = new Date()
	await db.transaction(async tx => {
		await tx
			.update(clientProfiles)
			.set({ firmSubOrgId: args.firmSubOrgId, invitedByEnpUserId: args.enpUserId, updatedAt: now })
			.where(and(eq(clientProfiles.userId, clientUserId), isNull(clientProfiles.firmSubOrgId)))
		await tx
			.update(users)
			.set({ activeWorkspace: "firm", updatedAt: now })
			.where(eq(users.id, clientUserId))
		await tx
			.update(sessions)
			.set({ activeWorkspace: "firm", updatedAt: now })
			.where(eq(sessions.userId, clientUserId))
	})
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
 *
 * T-014: an ENP whose firm is in the client firm's ENP pool also pairs (`enterprise_pool`).
 * For an existing job created as `enterprise_pool`, pass `jobPairingBasis` and
 * `jobEnpFirmSubOrgId`: it keeps passing after an unlink while the ENP is still in that firm
 * (Q6 A: in-flight work finishes; new bookings are refused).
 *
 * Returns the basis that allowed the pair, for stamping new jobs.
 */
export async function assertSameFirmOrIndependent(
	clientUserId: string,
	enpUserId: string,
	opts?: {
		clientActiveContext?: "personal" | "firm" | null
		jobWorkspaceSubOrgId?: string | null
		jobPairingBasis?: string | null
		jobEnpFirmSubOrgId?: string | null
	}
): Promise<JobPairingBasis> {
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

	const sameOrIndependent = evaluateEnterprisePairing(clientFirmId, enpFirmId, [])
	if (sameOrIndependent !== "mismatch") return sameOrIndependent

	if (
		opts?.jobPairingBasis === "enterprise_pool" &&
		enpFirmId &&
		opts.jobEnpFirmSubOrgId === enpFirmId
	) {
		return "enterprise_pool"
	}

	if (clientFirmId && enpFirmId) {
		const pool = await enterprisePoolFirmIds(clientFirmId)
		if (evaluateEnterprisePairing(clientFirmId, enpFirmId, pool) === "enterprise_pool") {
			return "enterprise_pool"
		}
	}

	if (
		!clientFirmId &&
		enpFirmId &&
		(await hasActiveEnterpriseIntakeEngagement(clientUserId, enpUserId))
	) {
		return "intake"
	}

	const { ORPCError } = await import("@orpc/server")
	throw new ORPCError("FORBIDDEN", { message: FIRM_PAIRING_MESSAGE })
}

/**
 * ENP-initiated job (T-014): when the client's firm pool contains the ENP's firm (and they
 * differ), returns the client's firm so the job is stamped into the client's firm workspace.
 */
export async function resolveEnpInitiatedPoolWorkspace(
	enpFirmId: string | null,
	clientUserId: string
): Promise<{ clientFirmId: string } | null> {
	if (!enpFirmId) return null
	const clientFirmId = await firmSubOrgIdForClientUser(clientUserId)
	if (!clientFirmId || clientFirmId === enpFirmId) return null
	const pool = await enterprisePoolFirmIds(clientFirmId)
	return pool.includes(enpFirmId) ? { clientFirmId } : null
}

/** Stamp for a new job: the ENP's firm at creation and the basis that allowed the pair (T-014). */
export async function jobPairingStamp(
	enpUserId: string | null | undefined,
	basis: JobPairingBasis | null
): Promise<{ enpFirmSubOrgId: string | null; pairingBasis: JobPairingBasis | null }> {
	const enpFirmSubOrgId = enpUserId ? await firmSubOrgIdForEnpUser(enpUserId) : null
	return { enpFirmSubOrgId, pairingBasis: basis }
}

type JobStamp = { enpFirmSubOrgId: string | null; pairingBasis: JobPairingBasis | null }

/**
 * T-014 MED2: a job whose ENP changed (reassignment). The firm is restamped to the new ENP's
 * firm (so department lists, in-flight counts and the after-unlink rule follow the ENP who now
 * serves it) and the pairing basis is re-evaluated for the new ENP with
 * `assertSameFirmOrIndependent`, never copied. The original job's enterprise_pool stamp only
 * carries over when the new ENP is in the very firm it was stamped with (same in-flight rule as
 * the original job). A new ENP who can't pair with the client is refused (FORBIDDEN).
 */
export async function reassignedJobStamp(
	newEnpUserId: string | null | undefined,
	original: {
		clientUserId: string
		workspaceSubOrgId: string | null
		pairingBasis: JobPairingBasis | null
		enpFirmSubOrgId: string | null
	}
): Promise<JobStamp> {
	const enpUserId = newEnpUserId?.trim()
	if (!enpUserId) return { enpFirmSubOrgId: null, pairingBasis: original.pairingBasis ?? null }
	const pairingBasis = await assertSameFirmOrIndependent(original.clientUserId, enpUserId, {
		jobWorkspaceSubOrgId: original.workspaceSubOrgId ?? null,
		jobPairingBasis: original.pairingBasis,
		jobEnpFirmSubOrgId: original.enpFirmSubOrgId,
	})
	return jobPairingStamp(enpUserId, pairingBasis)
}

/**
 * T-014 MED2: a review that now points at a replacement appointment takes that appointment's
 * stamp. A replacement from before MED2 has no stamp, so it is computed for its ENP.
 */
export async function reviewStampFromReplacement(
	replacement: {
		enpUserId: string | null
		enpFirmSubOrgId: string | null
		pairingBasis: JobPairingBasis | null
	},
	review: { pairingBasis: JobPairingBasis | null }
): Promise<JobStamp> {
	const pairingBasis = replacement.pairingBasis ?? review.pairingBasis ?? null
	if (replacement.enpFirmSubOrgId) {
		return { enpFirmSubOrgId: replacement.enpFirmSubOrgId, pairingBasis }
	}
	return jobPairingStamp(replacement.enpUserId, pairingBasis)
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
