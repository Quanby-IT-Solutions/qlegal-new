import { desc, eq, or } from "drizzle-orm"

import type { DocumentRevisionInfo } from "@repo/contracts"
import { qsignDocumentAccess } from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import { db } from "@/common/database/database.client"

import type { QsignDocumentAccessRow } from "./qsign-document-access.lookup"

type Reader = Pick<typeof db, "select">

/**
 * T-015: where a QS code sits in its corrected-copy chain, for the verify page. Null for a
 * version that was never corrected (the response then looks exactly as before). Never carries
 * the reason or who issued the correction (Q5).
 */
export async function documentRevisionInfo(
	access: Pick<
		QsignDocumentAccessRow,
		"id" | "revisionNumber" | "rootAccessId" | "supersededAt" | "supersededByAccessId" | "sealedAt"
	>,
	reader: Reader = db
): Promise<DocumentRevisionInfo | null> {
	if (access.revisionNumber === 0 && !access.supersededAt) return null
	const rootId = access.rootAccessId ?? access.id
	const chain = await reader
		.select({
			id: qsignDocumentAccess.id,
			code: qsignDocumentAccess.verificationCode,
			revisionNumber: qsignDocumentAccess.revisionNumber,
			supersededAt: qsignDocumentAccess.supersededAt,
		})
		.from(qsignDocumentAccess)
		.where(or(eq(qsignDocumentAccess.id, rootId), eq(qsignDocumentAccess.rootAccessId, rootId)))
		.orderBy(desc(qsignDocumentAccess.revisionNumber))
	const byId = new Map(chain.map(row => [row.id, row]))
	const root = byId.get(rootId)
	const head = chain.find(row => !row.supersededAt) ?? chain[0]
	const next = access.supersededByAccessId ? byId.get(access.supersededByAccessId) : undefined
	return {
		number: access.revisionNumber,
		originalCode: access.revisionNumber > 0 && root ? formatVerificationCode(root.code) : null,
		supersededAt: access.supersededAt?.toISOString() ?? null,
		supersededByCode: next ? formatVerificationCode(next.code) : null,
		currentCode: head && head.id !== access.id ? formatVerificationCode(head.code) : null,
		issuedAt: access.sealedAt.toISOString(),
	}
}
