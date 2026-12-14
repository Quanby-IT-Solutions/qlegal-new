import { ORPCError } from "@orpc/server"
import { and, asc, eq, inArray, isNotNull, like, ne, or, sql } from "drizzle-orm"

import type { RevisionDiff, RevisionOverrides } from "@repo/contracts"
import {
	notarizedDocumentRevisions,
	qsignDocumentAccess,
	qsignRenderSnapshots,
	quicksignProjects,
	registryActs,
	signingAuditEvents,
} from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"
import type { PadesLevel } from "@repo/signing"

import { db } from "@/common/database/database.client"
import { pdfLimits } from "@/common/signing/pdf-limits"
import { createQsignDocumentAccess } from "@/modules/v1/qsign-document-access/lib/create-qsign-document-access"
import {
	projectIdsForQsignDocumentAccess,
	type QsignDocumentAccessRow,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { isLockTimeout } from "@/modules/v1/qsign-signing/qsign-lock-timeout"
import type { PdfaOutcome } from "@/modules/v1/qsign-signing/qsign-notarize-package"
import type { SigningTx } from "@/modules/v1/qsign-signing/qsign-signing.lock"

import { renderSnapshotValues } from "./render-snapshot"

export type PublishCommit = {
	revisionId: string
	draftVersion: number
	reason: string
	diff: RevisionDiff
	overrides: RevisionOverrides
	actorUserId: string
	base: QsignDocumentAccessRow
	primaryProjectId: string
	enpUserId: string
	/** Original document the ENB act is keyed on (`qlegal-file:{id}`). */
	documentFileObjectId: string
	revisionNumber: number
	verificationCode: string
	fileObjectId: string
	sha256: string
	/** Reused legacy verify-page password (null: passwordless access, no mint). */
	password: string | null
	effectiveInput: Parameters<typeof renderSnapshotValues>[0]["input"]
	layoutVersion: number
	fieldTextRendered: boolean
	platformSealed: boolean
	padesLevel: PadesLevel | null
	pdfa?: PdfaOutcome
	/** T-015b `revision_published` certificate fields (absent for T-015 drafts). */
	certificateAudit?: Record<string, unknown>
	now: Date
}

export type PublishCommitResult = {
	accessId: string
	scReuploadActIds: string[]
	projectIds: string[]
}

function conflict(message: string, code: string): never {
	throw new ORPCError("CONFLICT", { message, data: { code } })
}

/** Text that must never be written into audit metadata (the verify-page password). */
export function assertNoSecrets(value: unknown, secrets: Array<string | null | undefined>) {
	const encoded = JSON.stringify(value)
	for (const secret of secrets) {
		if (secret && secret.length >= 6 && encoded.includes(secret)) {
			throw new Error("Refusing to store a secret in audit metadata")
		}
	}
}

/**
 * T-015 §3.7: one transaction that issues the corrected copy. Everything heavy (compose, seal,
 * upload) already happened; this only re-checks and links. Any failure rolls every row back and
 * the caller removes the orphan upload.
 */
export async function commitRevisionPublish(input: PublishCommit): Promise<PublishCommitResult> {
	try {
		return await db.transaction(async tx => {
			await tx.execute(
				sql`select set_config('lock_timeout', ${`${pdfLimits().lockWaitMs}ms`}, true)`
			)
			const projectIds = await projectIdsForQsignDocumentAccess(input.base, tx)
			const projects = await tx
				.select({
					id: quicksignProjects.id,
					notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				})
				.from(quicksignProjects)
				.where(inArray(quicksignProjects.id, projectIds))
				.orderBy(asc(quicksignProjects.id))
				.for("update")
			const [revision] = await tx
				.select()
				.from(notarizedDocumentRevisions)
				.where(eq(notarizedDocumentRevisions.id, input.revisionId))
				.for("update")
			if (!revision || revision.status !== "draft") {
				conflict("This draft is no longer open.", "DRAFT_STALE")
			}
			if (revision.draftVersion !== input.draftVersion) {
				conflict("Someone else changed this draft. Reload to see the latest.", "DRAFT_STALE")
			}
			if (revision.baseAccessId !== input.base.id) {
				conflict("A newer version was published. Start a new correction.", "REVISION_BASE_STALE")
			}
			const primary = projects.find(project => project.id === input.primaryProjectId)
			if (!primary || primary.notarizedFileObjectId !== input.base.notarizedFileObjectId) {
				conflict("A newer version was published. Start a new correction.", "REVISION_BASE_STALE")
			}
			const [baseNow] = await tx
				.select({ supersededAt: qsignDocumentAccess.supersededAt })
				.from(qsignDocumentAccess)
				.where(eq(qsignDocumentAccess.id, input.base.id))
				.for("update")
			if (!baseNow || baseNow.supersededAt) {
				conflict("A newer version was published. Start a new correction.", "REVISION_BASE_STALE")
			}
			const actMatch = and(
				eq(registryActs.enpUserId, input.enpUserId),
				like(registryActs.description, `%qlegal-file:${input.documentFileObjectId}%`)
			)
			const [voided] = await tx
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(and(actMatch, eq(registryActs.completionStatus, "void")))
				.limit(1)
			if (voided) {
				conflict("This ENB entry was voided, so the document can't be corrected.", "ENTRY_VOIDED")
			}

			const scope =
				input.base.appointmentId && input.base.documentFileObjectId
					? ({
							kind: "meeting",
							appointmentId: input.base.appointmentId,
							documentFileObjectId: input.base.documentFileObjectId,
						} as const)
					: ({ kind: "quicksign", quicksignProjectId: input.primaryProjectId } as const)
			const { accessId } = await createQsignDocumentAccess(tx, {
				verificationCode: input.verificationCode,
				notarizedFileObjectId: input.fileObjectId,
				primaryQuicksignProjectId: input.primaryProjectId,
				scope,
				enpUserId: input.enpUserId,
				sha256: input.sha256,
				sealedAt: input.now,
				password: input.password,
			})
			await tx
				.update(qsignDocumentAccess)
				.set({
					revisionNumber: input.revisionNumber,
					rootAccessId: input.base.rootAccessId ?? input.base.id,
					// The principal's consent on the verifier view carries over.
					verifierViewMode: input.base.verifierViewMode,
					verifierViewExpiresAt: input.base.verifierViewExpiresAt,
					verifierViewChangedAt: input.base.verifierViewChangedAt,
					verifierViewChangedByUserId: input.base.verifierViewChangedByUserId,
				})
				.where(eq(qsignDocumentAccess.id, accessId))
			await tx.insert(qsignRenderSnapshots).values(
				renderSnapshotValues({
					accessId,
					primaryQuicksignProjectId: input.primaryProjectId,
					source: "revision",
					input: input.effectiveInput,
					layoutVersion: input.layoutVersion,
					fieldTextRendered: input.fieldTextRendered,
					sealCards: input.overrides.sealCards,
					textOverlays: input.overrides.textOverlays,
				})
			)
			await tx
				.update(qsignDocumentAccess)
				.set({
					supersededAt: input.now,
					supersededByAccessId: accessId,
					supersedeReason: input.reason,
				})
				.where(eq(qsignDocumentAccess.id, input.base.id))
			await tx
				.update(quicksignProjects)
				.set({
					notarizedFileObjectId: input.fileObjectId,
					notarizedPdfSha256: input.sha256,
					currentRevisionNumber: input.revisionNumber,
					revisedAt: input.now,
					updatedAt: input.now,
				})
				.where(inArray(quicksignProjects.id, projectIds))
			await tx
				.update(notarizedDocumentRevisions)
				.set({
					status: "published",
					reason: input.reason,
					diff: input.diff,
					overrides: input.overrides,
					resultFileObjectId: input.fileObjectId,
					resultAccessId: accessId,
					resultSha256: input.sha256,
					platformSealed: input.platformSealed,
					padesLevel: input.padesLevel,
					pdfaStatus: input.pdfa?.status ?? null,
					publishedByUserId: input.actorUserId,
					publishedAt: input.now,
					updatedAt: input.now,
				})
				.where(eq(notarizedDocumentRevisions.id, input.revisionId))

			const fromCode = formatVerificationCode(input.base.verificationCode)
			const toCode = formatVerificationCode(input.verificationCode)
			const audits = projectIds.flatMap(projectId => [
				auditRow(projectId, input.actorUserId, "revision_published", input.now, {
					revisionId: input.revisionId,
					revisionNumber: input.revisionNumber,
					reason: input.reason,
					diff: input.diff,
					fromAccessId: input.base.id,
					toAccessId: accessId,
					fromCode,
					toCode,
					fromSha256: input.base.sha256,
					toSha256: input.sha256,
					fileObjectId: input.fileObjectId,
					platformSeal: input.platformSealed,
					padesLevel: input.padesLevel,
					...(input.pdfa ? { pdfa: input.pdfa } : {}),
					passwordRotated: Boolean(input.base.passwordHash?.trim()) && !input.password,
					...(input.certificateAudit ?? {}),
					actorRole: "super_admin",
				}),
				auditRow(projectId, input.actorUserId, "superseded", input.now, {
					accessId: input.base.id,
					supersededBy: accessId,
					code: fromCode,
					supersededByCode: toCode,
				}),
			])
			assertNoSecrets(audits, [input.password])
			await tx.insert(signingAuditEvents).values(audits)

			// §3.10: an act already at the Supreme Court re-uploads the corrected PDF.
			const flagged = await tx
				.update(registryActs)
				.set({ scUploadStatus: "reupload_pending", scUploadError: null, updatedAt: input.now })
				.where(
					and(
						actMatch,
						ne(registryActs.completionStatus, "void"),
						or(
							inArray(registryActs.scStatus, ["synced", "approved"]),
							and(isNotNull(registryActs.scExternalRef), ne(registryActs.scEnvironment, "stub"))
						)
					)
				)
				.returning({ id: registryActs.id })
			return { accessId, scReuploadActIds: flagged.map(row => row.id), projectIds }
		})
	} catch (error) {
		if (isLockTimeout(error)) {
			conflict("This document is busy. Try again in a moment.", "REVISION_BUSY")
		}
		throw error
	}
}

export function auditRow(
	projectId: string,
	actorUserId: string,
	event: "revision_published" | "superseded" | "revision_discarded",
	createdAt: Date,
	metadata: Record<string, unknown>
) {
	return {
		quicksignProjectId: projectId,
		appointmentId: null,
		documentFileObjectId: null,
		actorUserId,
		event,
		assentVersionId: null,
		clientTimezone: null,
		metadata,
		createdAt,
	}
}

export type { SigningTx }
