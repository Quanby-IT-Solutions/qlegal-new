import { and, eq, inArray } from "drizzle-orm"

import { qsignDocumentAccess, quicksignProjects } from "@repo/db/schema"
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

/** Every QuickSign project that shares the access row's sealed package. */
export async function projectIdsForQsignDocumentAccess(
	access: Pick<QsignDocumentAccessRow, "notarizedFileObjectId" | "primaryQuicksignProjectId">,
	reader: Reader = db
): Promise<string[]> {
	const rows = await reader
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.notarizedFileObjectId, access.notarizedFileObjectId))
	const ids = new Set(rows.map(row => row.id))
	ids.add(access.primaryQuicksignProjectId)
	return [...ids].sort()
}
