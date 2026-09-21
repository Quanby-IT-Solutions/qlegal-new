import { and, eq, inArray, isNull, ne } from "drizzle-orm"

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
	return `/v1/files/${id}`
}

export async function firmSubOrgIdForEnpUser(enpUserId: string): Promise<string | null> {
	const id = enpUserId.trim()
	if (!id) return null
	const [row] = await db
		.select({ subOrgId: enpProfiles.subOrgId, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
		.from(enpProfiles)
		.innerJoin(subOrgs, eq(enpProfiles.subOrgId, subOrgs.id))
		.where(eq(enpProfiles.userId, id))
		.limit(1)
	if (!row || row.kind !== "firm" || row.deletedAt) return null
	return row.subOrgId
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

/**
 * The firm each of [clientUserIds] belongs to, or `null` for an independent client.
 *
 * One query for a list of requests rather than one per row: the open pool is filtered by
 * this on every ENP's list, and a per-row lookup would make that list cost a round trip
 * per upload waiting to be claimed.
 */
export async function firmSubOrgIdsForClientUsers(
	clientUserIds: readonly string[]
): Promise<Map<string, string | null>> {
	const ids = [...new Set(clientUserIds.map(id => id.trim()).filter(Boolean))]
	const byUser = new Map<string, string | null>(ids.map(id => [id, null]))
	if (ids.length === 0) return byUser

	const rows = await db
		.select({
			userId: clientProfiles.userId,
			firmSubOrgId: clientProfiles.firmSubOrgId,
			kind: subOrgs.kind,
			deletedAt: subOrgs.deletedAt,
		})
		.from(clientProfiles)
		.leftJoin(subOrgs, eq(clientProfiles.firmSubOrgId, subOrgs.id))
		.where(inArray(clientProfiles.userId, ids))

	for (const row of rows) {
		if (!row.firmSubOrgId || row.kind !== "firm" || row.deletedAt) continue
		byUser.set(row.userId, row.firmSubOrgId)
	}
	return byUser
}

/**
 * Whether an ENP may see, open and claim an unclaimed upload from [clientUserId].
 *
 * **The open pool is not one pool.** An independent client's upload is the marketplace, and
 * any independent notary may take it; a firm client's upload belongs to that firm, and only
 * that firm's notaries may. Both sides are read fresh, because a client who joins a firm
 * between uploading and being claimed has changed which of the two their document is in.
 */
export async function enpMayTakeOpenUpload(
	clientUserId: string,
	enpUserId: string
): Promise<boolean> {
	const [clientFirmId, enpFirmId] = await Promise.all([
		firmSubOrgIdForClientUser(clientUserId),
		firmSubOrgIdForEnpUser(enpUserId),
	])
	return evaluateFirmPairing(clientFirmId, enpFirmId) === "ok"
}

export async function firmSubOrgIdForOwner(userId: string): Promise<string | null> {
	const id = userId.trim()
	if (!id) return null
	const [row] = await db
		.select({ id: subOrgs.id })
		.from(subOrgs)
		.where(and(eq(subOrgs.ownerId, id), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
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

/** Firm id for notary directory search so joined clients see that firm's ENPs. */
export async function firmSubOrgIdForDirectoryViewer(userId: string): Promise<string | null> {
	const id = userId.trim()
	if (!id) return null
	const [clientFirmId, enpFirmId, ownedFirmId] = await Promise.all([
		firmSubOrgIdForClientUser(id),
		firmSubOrgIdForEnpUser(id),
		firmSubOrgIdForOwner(id),
	])
	return pickDirectoryViewerFirmId(clientFirmId, enpFirmId, ownedFirmId)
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

export async function assertSameFirmOrIndependent(
	clientUserId: string,
	enpUserId: string
): Promise<void> {
	const [clientFirmId, enpFirmId] = await Promise.all([
		firmSubOrgIdForClientUser(clientUserId),
		firmSubOrgIdForEnpUser(enpUserId),
	])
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
	}
}
