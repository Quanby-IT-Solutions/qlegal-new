import { and, desc, eq, inArray, isNotNull, or } from "drizzle-orm"

import { fileObjects, qsignDocumentAccess, quicksignProjects } from "@repo/db/schema"
import { formatVerificationCode, normalizeVerificationCode } from "@repo/notarial-pdf"

import { db } from "@/common/database/database.client"
import { qlegalVerifyOrigin } from "@/common/notarial/qlegal-notarial-render-adapter"

export type QsignDocumentAccessRow = typeof qsignDocumentAccess.$inferSelect

type Reader = Pick<typeof db, "select">

/** `{origin}/verify/document/QS-XXXXX-XXXXX`, the same link the certificate QR carries. */
export function qsignDocumentVerifyUrl(verificationCode: string): string {
	return `${qlegalVerifyOrigin()}/verify/document/${formatVerificationCode(verificationCode)}`
}

/** The access row for a code as typed or scanned (any case, with or without `QS-`). */
export async function findQsignDocumentAccessByCode(
	rawCode: string,
	reader: Reader = db
): Promise<QsignDocumentAccessRow | null> {
	const code = normalizeVerificationCode(rawCode)
	if (!code) return null
	const [row] = await reader
		.select()
		.from(qsignDocumentAccess)
		.where(eq(qsignDocumentAccess.verificationCode, code))
		.limit(1)
	return row ?? null
}

/** The access row for a QuickSign project's sealed package; null for DocOnChain or unsealed. */
export async function findQsignDocumentAccessForProject(
	projectId: string,
	reader: Reader = db
): Promise<QsignDocumentAccessRow | null> {
	const [row] = await reader
		.select({ access: qsignDocumentAccess })
		.from(quicksignProjects)
		.innerJoin(
			qsignDocumentAccess,
			eq(qsignDocumentAccess.notarizedFileObjectId, quicksignProjects.notarizedFileObjectId)
		)
		.where(and(eq(quicksignProjects.id, projectId), eq(quicksignProjects.signingProvider, "qsign")))
		.limit(1)
	return row?.access ?? null
}

/**
 * Access rows for the ENP's projects on these original documents, keyed
 * `{enpUserId}:{documentFileObjectId}` (the ENB act's lookup key).
 */
export async function findQsignDocumentAccessForDocuments(
	enpUserIds: string[],
	documentFileObjectIds: string[],
	reader: Reader = db
): Promise<Map<string, QsignDocumentAccessRow>> {
	const byKey = new Map<string, QsignDocumentAccessRow>()
	if (!enpUserIds.length || !documentFileObjectIds.length) return byKey
	const rows = await reader
		.select({
			enpUserId: quicksignProjects.enpUserId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			access: qsignDocumentAccess,
		})
		.from(quicksignProjects)
		.innerJoin(
			qsignDocumentAccess,
			eq(qsignDocumentAccess.notarizedFileObjectId, quicksignProjects.notarizedFileObjectId)
		)
		.where(
			and(
				inArray(quicksignProjects.documentFileObjectId, documentFileObjectIds),
				inArray(quicksignProjects.enpUserId, enpUserIds),
				eq(quicksignProjects.signingProvider, "qsign")
			)
		)
	for (const row of rows) {
		const key = `${row.enpUserId}:${row.documentFileObjectId}`
		const current = byKey.get(key)
		if (!current || current.sealedAt < row.access.sealedAt) byKey.set(key, row.access)
	}
	return byKey
}

/**
 * Every QuickSign project that shares the access row's sealed package. T-015: a corrected copy
 * repoints the projects to the new file, so for any version in a supersede chain this resolves
 * the whole chain (root + revisions) and also matches `original_notarized_file_object_id`;
 * linked signers on a superseded code keep their party access and History.
 */
export async function projectIdsForQsignDocumentAccess(
	access: Pick<QsignDocumentAccessRow, "notarizedFileObjectId" | "primaryQuicksignProjectId"> &
		Partial<
			Pick<QsignDocumentAccessRow, "id" | "rootAccessId" | "supersededAt" | "supersededByAccessId">
		>,
	reader: Reader = db
): Promise<string[]> {
	const fileIds = new Set([access.notarizedFileObjectId])
	const ids = new Set([access.primaryQuicksignProjectId])
	const rootId = access.rootAccessId ?? access.id ?? null
	const inChain = Boolean(access.rootAccessId || access.supersededAt || access.supersededByAccessId)
	if (rootId && inChain) {
		const chain = await reader
			.select({
				notarizedFileObjectId: qsignDocumentAccess.notarizedFileObjectId,
				primaryQuicksignProjectId: qsignDocumentAccess.primaryQuicksignProjectId,
			})
			.from(qsignDocumentAccess)
			.where(or(eq(qsignDocumentAccess.id, rootId), eq(qsignDocumentAccess.rootAccessId, rootId)))
		for (const row of chain) {
			fileIds.add(row.notarizedFileObjectId)
			ids.add(row.primaryQuicksignProjectId)
		}
	}
	const files = [...fileIds]
	const rows = await reader
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(
			or(
				inArray(quicksignProjects.notarizedFileObjectId, files),
				inArray(quicksignProjects.originalNotarizedFileObjectId, files)
			)
		)
	for (const row of rows) ids.add(row.id)
	return [...ids].sort()
}

/** A SHA-256 as sent by a client: exactly 64 hex characters, lowercased; else null. */
export function normalizeSha256Hex(raw: string | null | undefined): string | null {
	const value = raw?.trim().toLowerCase() ?? ""
	return /^[0-9a-f]{64}$/.test(value) ? value : null
}

/**
 * The access row whose sealed package has exactly these bytes. `sha256` is taken over the
 * final delivered file (after the optional qpdf encryption and both signatures), so an
 * unmodified copy of the original download matches without its password.
 */
export async function findQsignDocumentAccessBySha256(
	sha256: string,
	reader: Reader = db
): Promise<QsignDocumentAccessRow | null> {
	const [row] = await reader
		.select()
		.from(qsignDocumentAccess)
		.where(eq(qsignDocumentAccess.sha256, sha256))
		.orderBy(desc(qsignDocumentAccess.sealedAt))
		.limit(1)
	return row ?? null
}

/**
 * A qsign project sealed before access rows (and QS codes) existed: its
 * `notarized_pdf_sha256` still names the delivered bytes. Only used when no access row
 * matches.
 */
export async function findSealedQsignProjectBySha256(sha256: string, reader: Reader = db) {
	const [row] = await reader
		.select({
			id: quicksignProjects.id,
			enpUserId: quicksignProjects.enpUserId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			title: quicksignProjects.title,
			sealedAt: quicksignProjects.sealedAt,
		})
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.notarizedPdfSha256, sha256),
				eq(quicksignProjects.signingProvider, "qsign"),
				isNotNull(quicksignProjects.sealedAt)
			)
		)
		.orderBy(desc(quicksignProjects.sealedAt))
		.limit(1)
	return row ?? null
}

export type ArchivedNotarizedProjectRow = {
	id: string
	enpUserId: string
	documentFileObjectId: string | null
	title: string | null
	sealedAt: Date | null
}

/**
 * A project whose archived sealed PDF (`notarized_file_object_id` → `file_objects.sha256`)
 * matches the uploaded bytes. Covers DocOnChain-era archives that never got a QS access row.
 */
export async function findArchivedNotarizedProjectBySha256(
	sha256: string,
	reader: Reader = db
): Promise<ArchivedNotarizedProjectRow | null> {
	const [row] = await reader
		.select({
			id: quicksignProjects.id,
			enpUserId: quicksignProjects.enpUserId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			title: quicksignProjects.title,
			sealedAt: quicksignProjects.sealedAt,
		})
		.from(quicksignProjects)
		.innerJoin(fileObjects, eq(fileObjects.id, quicksignProjects.notarizedFileObjectId))
		.where(and(eq(fileObjects.sha256, sha256), isNotNull(quicksignProjects.notarizedFileObjectId)))
		.orderBy(desc(quicksignProjects.updatedAt))
		.limit(1)
	return row ?? null
}
