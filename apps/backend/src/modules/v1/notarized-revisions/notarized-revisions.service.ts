import { Inject, Injectable, Logger, Optional } from "@nestjs/common"
import { createHash } from "node:crypto"
import { ORPCError } from "@orpc/server"
import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNotNull,
	like,
	lt,
	or,
	sql,
	type SQL,
} from "drizzle-orm"
import type { Response } from "express"

import {
	canonicalRevisionDiffJson,
	NotarizedDocumentsListQuerySchema,
	RevisionOverridesSchema,
	type DiscardRevisionDraftInput,
	type NotarizedDocumentDetail,
	type NotarizedDocumentRow,
	type NotarizedDocumentsListQuery,
	type NotarizedDocumentsListResult,
	type NotarizedDocumentVersion,
	type NotarizedRevision,
	type NotarizedRevisionPage,
	type PublishRevisionInput,
	type PublishRevisionResult,
	type RetryScReuploadResult,
	type RevisionEditorState,
	type RevisionOverrides,
	type SaveRevisionDraftInput,
	type SaveRevisionDraftResult,
} from "@repo/contracts"
import {
	enpProfiles,
	notarizedDocumentRevisions,
	qsignDocumentAccess,
	quicksignProjects,
	registryActs,
	signingAuditEvents,
	users,
} from "@repo/db/schema"
import {
	formatVerificationCode,
	generateVerificationCode,
	normalizeVerificationCode,
} from "@repo/notarial-pdf"
import type { CertificateSource } from "@repo/signing"

import { db } from "@/common/database/database.client"
import { PadesLtvService } from "@/common/signing/pades-ltv.service"
import { pdfLimits } from "@/common/signing/pdf-limits"
import { isQsignPdfaEnabled } from "@/common/signing/pdfa/pdfa-flag"
import { ORG_SEAL_SOURCE } from "@/common/signing/signing.tokens"
import {
	ComplianceAccessLogService,
	type AccessAction,
} from "@/modules/v1/compliance-audit/access-log.service"
import { FilesService } from "@/modules/v1/files/files.service"
import { revealQsignDocumentPassword } from "@/modules/v1/qsign-document-access/lib/document-access-password"
import { publicPartiesFromAct } from "@/modules/v1/qsign-document-access/lib/public-verification-record"
import {
	findQsignDocumentAccessForProject,
	projectIdsForQsignDocumentAccess,
	qsignDocumentVerifyUrl,
	type QsignDocumentAccessRow,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import {
	revisionSealReason,
	sealRevisionPackage,
	sha256Hex,
} from "@/modules/v1/qsign-signing/qsign-notarize-package"
import { isScReuploadStatus, RegistryService } from "@/modules/v1/registry/registry.service"

import {
	affiantRows,
	computeRevisionDiff,
	revisionDiffHash,
	revisionDiffIsEmpty,
} from "./lib/render-snapshot"
import {
	composeRevision,
	effectiveRenderInput,
	loadRevisionSources,
	revisionPages,
	revisionPrintsTextFields,
	type RevisionBase,
	type RevisionProject,
	type RevisionSources,
} from "./lib/revision-composer"
import { RevisionDeliveryService } from "./lib/revision-delivery.service"
import { auditRow, commitRevisionPublish } from "./lib/revision-publish"
import {
	assertAffiantOverrides,
	enbNameMismatchWarnings,
	validateRevisionOverrides,
} from "./lib/revision-validation"
import {
	backfillRenderSnapshot,
	findRenderSnapshot,
	snapshotFromRow,
	type LoadedSnapshot,
} from "./lib/snapshot-backfill"

const PREVIEW_LIMIT_PER_MINUTE = 10
const PAGE_CACHE_MAX = 12

type RevisionRow = typeof notarizedDocumentRevisions.$inferSelect

export type RevisionActor = { userId: string; role: string | null }

function notFound(message = "Notarized document not found."): never {
	throw new ORPCError("NOT_FOUND", { message })
}

function conflict(message: string, code: string): never {
	throw new ORPCError("CONFLICT", { message, data: { code } })
}

/** `YYYY-MM-DD` (Asia/Manila) → the UTC instant that day starts. */
function manilaDayStart(day: string): Date {
	return new Date(`${day}T00:00:00+08:00`)
}

function enpDisplayName(row: {
	prefix: string | null
	firstName: string | null
	lastName: string | null
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "Electronic Notary Public"
}

/**
 * T-015 Super Admin "Notarized Documents": corrected copies of sealed QSign packages. Every
 * route is behind `super_admin` + QSIGN_DOCUMENT_REVISIONS_ENABLED (controllers). The original
 * stays immutable; a correction is rebuilt from `qs_original`, gets a new QS code, and the old
 * code shows as superseded.
 */
@Injectable()
export class NotarizedRevisionsService {
	private readonly log = new Logger(NotarizedRevisionsService.name)
	/** Page geometry + watermarked backdrop per base version (and text-field choice). */
	private readonly backdrops = new Map<
		string,
		{ pages: NotarizedRevisionPage[]; backdrop: Uint8Array }
	>()
	private readonly previewHits = new Map<string, number[]>()

	constructor(
		private readonly files: FilesService,
		private readonly registry: RegistryService,
		private readonly accessLog: ComplianceAccessLogService,
		private readonly delivery: RevisionDeliveryService,
		@Inject(ORG_SEAL_SOURCE) private readonly orgSeal: CertificateSource | null,
		@Optional() private readonly ltv?: PadesLtvService
	) {}

	// ---------------------------------------------------------------- list / get

	async list(rawQuery: NotarizedDocumentsListQuery): Promise<NotarizedDocumentsListResult> {
		const query = NotarizedDocumentsListQuerySchema.parse(rawQuery)
		const filters: SQL[] = [
			eq(quicksignProjects.signingProvider, "qsign"),
			isNotNull(quicksignProjects.sealedAt),
			// One row per sealed package: linked projects share the access row, list it once
			// under its canonical (primary) project.
			eq(quicksignProjects.id, qsignDocumentAccess.primaryQuicksignProjectId),
		]
		if (query.enpUserId) filters.push(eq(quicksignProjects.enpUserId, query.enpUserId))
		if (query.from) filters.push(gte(quicksignProjects.sealedAt, manilaDayStart(query.from)))
		if (query.to) {
			const end = manilaDayStart(query.to)
			end.setUTCDate(end.getUTCDate() + 1)
			filters.push(lt(quicksignProjects.sealedAt, end))
		}
		const q = query.q?.trim()
		if (q) {
			const code = normalizeVerificationCode(q)
			const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`
			const textMatch = or(
				ilike(quicksignProjects.title, pattern),
				sql`concat_ws(' ', ${enpProfiles.firstName}, ${enpProfiles.lastName}) ilike ${pattern}`,
				code ? eq(qsignDocumentAccess.verificationCode, code) : undefined
			)
			if (textMatch) filters.push(textMatch)
		}
		const where = and(...filters)
		const base = db
			.select({
				projectId: quicksignProjects.id,
				title: quicksignProjects.title,
				enpUserId: quicksignProjects.enpUserId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				sealedAt: quicksignProjects.sealedAt,
				revisedAt: quicksignProjects.revisedAt,
				currentRevisionNumber: quicksignProjects.currentRevisionNumber,
				code: qsignDocumentAccess.verificationCode,
				rootAccessId: qsignDocumentAccess.rootAccessId,
				accessDocumentFileObjectId: qsignDocumentAccess.documentFileObjectId,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(quicksignProjects)
			.innerJoin(
				qsignDocumentAccess,
				eq(qsignDocumentAccess.notarizedFileObjectId, quicksignProjects.notarizedFileObjectId)
			)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, quicksignProjects.enpUserId))
			.where(where)
		const [rows, [total]] = await Promise.all([
			base
				.orderBy(desc(quicksignProjects.sealedAt), asc(quicksignProjects.id))
				.limit(query.limit)
				.offset((query.page - 1) * query.limit),
			db
				.select({ value: count() })
				.from(quicksignProjects)
				.innerJoin(
					qsignDocumentAccess,
					eq(qsignDocumentAccess.notarizedFileObjectId, quicksignProjects.notarizedFileObjectId)
				)
				.leftJoin(enpProfiles, eq(enpProfiles.userId, quicksignProjects.enpUserId))
				.where(where),
		])
		const rootIds = [...new Set(rows.map(row => row.rootAccessId).filter(Boolean))] as string[]
		const roots = rootIds.length
			? await db
					.select({ id: qsignDocumentAccess.id, code: qsignDocumentAccess.verificationCode })
					.from(qsignDocumentAccess)
					.where(inArray(qsignDocumentAccess.id, rootIds))
			: []
		const rootCode = new Map(roots.map(row => [row.id, row.code]))
		const items: NotarizedDocumentRow[] = await Promise.all(
			rows.map(async row => {
				const act = await this.enbAct(
					row.enpUserId,
					row.accessDocumentFileObjectId ?? row.documentFileObjectId
				)
				return {
					projectId: row.projectId,
					title: row.title,
					actType: act?.actType ?? null,
					currentCode: formatVerificationCode(row.code),
					originalCode: formatVerificationCode(
						(row.rootAccessId && rootCode.get(row.rootAccessId)) || row.code
					),
					enpName: enpDisplayName(row),
					sealedAt: row.sealedAt!.toISOString(),
					revisedAt: row.revisedAt?.toISOString() ?? null,
					currentRevisionNumber: row.currentRevisionNumber,
					enbEntryNumber: act?.entryNumber?.trim() || null,
					scStatus: act?.scStatus ?? null,
					scUploadStatus: scUploadStatusOf(act?.scUploadStatus),
				}
			})
		)
		return { items, total: Number(total?.value ?? 0), page: query.page, limit: query.limit }
	}

	async get(projectId: string, actor: RevisionActor): Promise<NotarizedDocumentDetail> {
		const { project, access } = await this.revisableHead(projectId)
		await this.logAccess(actor, "view_document_revision", access.id, { projectId, view: "detail" })
		const documentFileObjectId = access.documentFileObjectId ?? project.documentFileObjectId
		const rootId = access.rootAccessId ?? access.id
		const [act, enp, chain, revisions, draft, linked, sealedEvent] = await Promise.all([
			this.enbAct(project.enpUserId, documentFileObjectId),
			this.enpName(project.enpUserId),
			db
				.select()
				.from(qsignDocumentAccess)
				.where(or(eq(qsignDocumentAccess.id, rootId), eq(qsignDocumentAccess.rootAccessId, rootId)))
				.orderBy(desc(qsignDocumentAccess.revisionNumber)),
			db
				.select({
					revision: notarizedDocumentRevisions,
					publisherName: users.name,
				})
				.from(notarizedDocumentRevisions)
				.leftJoin(users, eq(users.id, notarizedDocumentRevisions.publishedByUserId))
				.where(
					and(
						eq(notarizedDocumentRevisions.primaryQuicksignProjectId, project.id),
						eq(notarizedDocumentRevisions.status, "published")
					)
				),
			this.openDraft(project.id),
			projectIdsForQsignDocumentAccess(access),
			db
				.select({ metadata: signingAuditEvents.metadata })
				.from(signingAuditEvents)
				.where(
					and(
						eq(signingAuditEvents.quicksignProjectId, project.id),
						eq(signingAuditEvents.event, "sealed")
					)
				)
				.orderBy(asc(signingAuditEvents.createdAt))
				.limit(1),
		])
		const codeOf = new Map(chain.map(row => [row.id, row.verificationCode]))
		const byResult = new Map(revisions.map(row => [row.revision.resultAccessId, row] as const))
		const sealedMeta = (sealedEvent[0]?.metadata ?? {}) as Record<string, unknown>
		const versions: NotarizedDocumentVersion[] = chain.map(row => {
			const published = byResult.get(row.id)
			const isOriginal = row.revisionNumber === 0
			return {
				accessId: row.id,
				code: formatVerificationCode(row.verificationCode),
				revisionNumber: row.revisionNumber,
				sha256: row.sha256,
				sealedAt: row.sealedAt.toISOString(),
				supersededAt: row.supersededAt?.toISOString() ?? null,
				supersededByCode: row.supersededByAccessId
					? formatVerificationCode(codeOf.get(row.supersededByAccessId) ?? "")
					: null,
				reason: published?.revision.reason ?? null,
				publishedBy: published ? { name: published.publisherName?.trim() || "Super Admin" } : null,
				platformSealed: isOriginal
					? typeof sealedMeta.platformSeal === "boolean"
						? sealedMeta.platformSeal
						: null
					: (published?.revision.platformSealed ?? null),
				padesLevel: isOriginal
					? typeof sealedMeta.padesLevel === "string"
						? sealedMeta.padesLevel
						: null
					: (published?.revision.padesLevel ?? null),
				verifyUrl: qsignDocumentVerifyUrl(row.verificationCode),
			}
		})
		const root = chain.find(row => row.id === rootId)
		return {
			projectId: project.id,
			title: project.title,
			actType: act?.actType ?? null,
			enpName: enp,
			enbEntryNumber: act?.entryNumber?.trim() || null,
			notarialRegistryId: act?.nrid ?? null,
			notarizedAt: (root ?? access).sealedAt.toISOString(),
			currentCode: formatVerificationCode(access.verificationCode),
			originalCode: formatVerificationCode((root ?? access).verificationCode),
			currentRevisionNumber: access.revisionNumber,
			currentAccessId: access.id,
			entryVoided: act?.completionStatus === "void",
			linkedProjectCount: Math.max(0, linked.length - 1),
			scStatus: act?.scStatus ?? null,
			scUploadStatus: scUploadStatusOf(act?.scUploadStatus),
			scUploadError: act?.scUploadError ?? null,
			versions,
			draft: draft
				? {
						revisionId: draft.id,
						revisionNumber: draft.revisionNumber,
						draftVersion: draft.draftVersion,
						createdAt: draft.createdAt.toISOString(),
						updatedAt: draft.updatedAt.toISOString(),
					}
				: null,
		}
	}

	// ---------------------------------------------------------------- drafts

	async createDraft(projectId: string, actor: RevisionActor): Promise<NotarizedRevision> {
		const { project, access } = await this.revisableHead(projectId)
		const act = await this.enbAct(
			project.enpUserId,
			access.documentFileObjectId ?? project.documentFileObjectId
		)
		if (act?.completionStatus === "void") {
			conflict("This ENB entry was voided, so the document can't be corrected.", "ENTRY_VOIDED")
		}
		const snapshot = await this.snapshotFor(access)
		await db
			.insert(notarizedDocumentRevisions)
			.values({
				primaryQuicksignProjectId: project.id,
				baseAccessId: access.id,
				revisionNumber: access.revisionNumber + 1,
				status: "draft",
				overrides: {
					affiants: [],
					sealCards: snapshot.sealCards,
					textOverlays: snapshot.textOverlays,
				},
				createdByUserId: actor.userId,
			})
			.onConflictDoNothing()
		const draft = await this.openDraft(project.id)
		if (!draft) conflict("The draft could not be opened. Try again.", "DRAFT_STALE")
		await this.logAccess(actor, "edit_document_revision", access.id, {
			projectId,
			revisionId: draft.id,
			step: "open_draft",
		})
		return revisionDto(draft)
	}

	async getEditorState(revisionId: string, actor: RevisionActor): Promise<RevisionEditorState> {
		const ctx = await this.draftContext(revisionId)
		await this.logAccess(actor, "view_document_revision", ctx.base.access.id, {
			revisionId,
			view: "editor",
		})
		const overrides = parseOverrides(ctx.revision.overrides)
		const { pages } = await this.backdropFor(ctx, overrides)
		const diff = this.diffFor(ctx, overrides)
		const warnings = [
			...(await validateRevisionOverrides({
				overrides,
				pages,
				affiantCount: ctx.base.snapshot.input.affiants.length,
				mode: "save",
			}).catch(() => [])),
			...this.nameWarnings(ctx, overrides),
		]
		const originalAccessId = ctx.base.access.rootAccessId ?? ctx.base.access.id
		return {
			revisionId: ctx.revision.id,
			projectId: ctx.base.project.id,
			title: ctx.base.project.title,
			revisionNumber: ctx.revision.revisionNumber,
			draftVersion: ctx.revision.draftVersion,
			baseAccessId: ctx.base.access.id,
			baseCode: formatVerificationCode(ctx.base.access.verificationCode),
			notarizedAt: ctx.base.snapshot.input.notarizedAt.toISOString(),
			affiants: affiantRows(ctx.base.snapshot.input),
			enbPartyNames: ctx.enbPartyNames,
			pages,
			overrides,
			baseSealCards: ctx.base.snapshot.sealCards,
			baseTextOverlays: ctx.base.snapshot.textOverlays,
			snapshotSource: ctx.base.snapshot.source,
			snapshotCreatedAt: ctx.base.snapshot.createdAt.toISOString(),
			fieldTextRendered: ctx.base.snapshot.fieldTextRendered,
			platformSealConfigured: Boolean(this.orgSeal),
			scReuploadExpected: ctx.scSynced,
			diff,
			warnings,
			originalVersionAccessId: originalAccessId,
		}
	}

	async saveDraft(
		input: SaveRevisionDraftInput,
		actor: RevisionActor
	): Promise<SaveRevisionDraftResult> {
		const ctx = await this.draftContext(input.revisionId)
		// Guard L3: everything that can reject user input runs before the backdrop is composed,
		// so bad input answers 400 instead of failing inside the PDF composer (500).
		const overrides = parseOverridesInput(input.overrides)
		assertAffiantOverrides(overrides, ctx.base.snapshot.input.affiants.length)
		// Schema check of the corrected certificate input (e.g. an emptied name).
		this.assertRenderable(ctx, overrides)
		const { pages } = await this.backdropFor(ctx, overrides)
		const warnings = [
			...(await validateRevisionOverrides({
				overrides,
				pages,
				affiantCount: ctx.base.snapshot.input.affiants.length,
				mode: "save",
			})),
			...this.nameWarnings(ctx, overrides),
		]
		const updated = await db
			.update(notarizedDocumentRevisions)
			.set({
				overrides,
				draftVersion: sql`${notarizedDocumentRevisions.draftVersion} + 1`,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(notarizedDocumentRevisions.id, input.revisionId),
					eq(notarizedDocumentRevisions.status, "draft"),
					eq(notarizedDocumentRevisions.draftVersion, input.draftVersion)
				)
			)
			.returning({ draftVersion: notarizedDocumentRevisions.draftVersion })
		if (!updated[0]) {
			conflict("Someone else changed this draft. Reload to see the latest.", "DRAFT_STALE")
		}
		await this.logAccess(actor, "edit_document_revision", ctx.base.access.id, {
			revisionId: input.revisionId,
			step: "save",
			draftVersion: updated[0].draftVersion,
		})
		return { draftVersion: updated[0].draftVersion, warnings, diff: this.diffFor(ctx, overrides) }
	}

	async discardDraft(input: DiscardRevisionDraftInput, actor: RevisionActor) {
		const [revision] = await db
			.select()
			.from(notarizedDocumentRevisions)
			.where(eq(notarizedDocumentRevisions.id, input.revisionId))
			.limit(1)
		if (!revision) notFound("Draft not found.")
		const now = new Date()
		const updated = await db.transaction(async tx => {
			const rows = await tx
				.update(notarizedDocumentRevisions)
				.set({ status: "discarded", discardedAt: now, updatedAt: now })
				.where(
					and(
						eq(notarizedDocumentRevisions.id, input.revisionId),
						eq(notarizedDocumentRevisions.status, "draft"),
						eq(notarizedDocumentRevisions.draftVersion, input.draftVersion)
					)
				)
				.returning({ id: notarizedDocumentRevisions.id })
			if (rows[0]) {
				await tx.insert(signingAuditEvents).values(
					auditRow(revision.primaryQuicksignProjectId, actor.userId, "revision_discarded", now, {
						revisionId: revision.id,
						revisionNumber: revision.revisionNumber,
						baseAccessId: revision.baseAccessId,
						actorRole: "super_admin",
					})
				)
			}
			return rows
		})
		if (!updated[0]) {
			conflict("Someone else changed this draft. Reload to see the latest.", "DRAFT_STALE")
		}
		await this.logAccess(actor, "edit_document_revision", revision.baseAccessId, {
			revisionId: revision.id,
			step: "discard",
		})
		return { ok: true as const }
	}

	// ---------------------------------------------------------------- publish

	async publish(input: PublishRevisionInput, actor: RevisionActor): Promise<PublishRevisionResult> {
		const ctx = await this.draftContext(input.revisionId)
		if (ctx.revision.draftVersion !== input.draftVersion) {
			conflict("Someone else changed this draft. Reload to see the latest.", "DRAFT_STALE")
		}
		if (input.expectedBaseAccessId !== ctx.base.access.id) {
			conflict("A newer version was published. Start a new correction.", "REVISION_BASE_STALE")
		}
		if (ctx.voided) {
			conflict("This ENB entry was voided, so the document can't be corrected.", "ENTRY_VOIDED")
		}
		const overrides = parseOverrides(ctx.revision.overrides)
		const { pages } = await this.backdropFor(ctx, overrides)
		await validateRevisionOverrides({
			overrides,
			pages,
			affiantCount: ctx.base.snapshot.input.affiants.length,
			mode: "publish",
		})
		const diff = this.diffFor(ctx, overrides)
		if (revisionDiffHash(diff) !== input.confirmDiffHash) {
			conflict("The changes differ from what you reviewed. Review them again.", "DIFF_CHANGED")
		}
		if (revisionDiffIsEmpty(diff)) {
			throw new ORPCError("BAD_REQUEST", { message: "There are no changes to publish." })
		}

		const now = new Date()
		const verificationCode = generateVerificationCode()
		const effectiveInput = effectiveRenderInput(ctx.base, ctx.sources, overrides)
		const composed = await composeRevision({
			base: ctx.base,
			sources: ctx.sources,
			overrides,
			mode: "publish",
			revisionNumber: ctx.revision.revisionNumber,
			verificationCode,
			issuedAt: now,
		})
		if (composed.textOverflowIds.length > 0) {
			throw new ORPCError("UNPROCESSABLE_CONTENT", {
				message: "Text doesn't fit its box. Make the box larger or the text shorter.",
				data: { code: "TEXT_OVERFLOW" },
			})
		}
		const limits = pdfLimits()
		const startedAt = Date.now()
		const crls = this.ltv?.configured() ? await this.ltv.revocationMaterial() : null
		const sealed = await sealRevisionPackage({
			bytes: composed.bytes,
			orgSeal: this.orgSeal,
			reason: revisionSealReason(ctx.revision.revisionNumber, ctx.originalCode),
			pdfa: isQsignPdfaEnabled()
				? { deadlineAt: startedAt + limits.sealMs - 30_000, timeoutMs: limits.pdfaMs }
				: null,
			ltv: this.ltv
				? ({ encrypted, pdfa }) =>
						this.ltv!.createArchiver({
							crls: crls?.crls,
							encrypted,
							pdfa,
							notes: crls?.note ? [crls.note] : undefined,
							revocationGap: Boolean(crls?.note),
						})
				: null,
		})
		const sha256 = sha256Hex(sealed.bytes)
		const subOrgId = await this.enpSubOrg(ctx.base.project.enpUserId)
		const uploaded = await this.files.uploadNotarizedPdfBuffer({
			subOrgId,
			ownerUserId: ctx.base.project.enpUserId,
			buffer: Buffer.from(sealed.bytes),
			originalName: ctx.base.project.title,
		})
		const password = revealQsignDocumentPassword(ctx.base.access.passwordCiphertext)
		let committed: Awaited<ReturnType<typeof commitRevisionPublish>>
		try {
			committed = await commitRevisionPublish({
				revisionId: ctx.revision.id,
				draftVersion: input.draftVersion,
				reason: input.reason.trim(),
				diff,
				overrides,
				actorUserId: actor.userId,
				base: ctx.base.access,
				primaryProjectId: ctx.base.project.id,
				enpUserId: ctx.base.project.enpUserId,
				documentFileObjectId: ctx.documentFileObjectId,
				revisionNumber: ctx.revision.revisionNumber,
				verificationCode,
				fileObjectId: uploaded.fileObjectId,
				sha256,
				password,
				effectiveInput,
				layoutVersion: ctx.base.snapshot.layoutVersion,
				fieldTextRendered: revisionPrintsTextFields(ctx.base, overrides),
				platformSealed: sealed.platformSealed,
				padesLevel: sealed.padesLevel,
				...(sealed.pdfa ? { pdfa: sealed.pdfa } : {}),
				now,
			})
		} catch (error) {
			// Never mask the publish error with a cleanup failure (e.g. the notarized-record guard).
			await this.files.discardOrphanUpload(uploaded.fileObjectId).catch(cleanup => {
				const message = cleanup instanceof Error ? cleanup.message : String(cleanup)
				this.log.warn(
					`Orphan upload ${uploaded.fileObjectId} not discarded: ${message.slice(0, 200)}`
				)
			})
			throw error
		}
		this.backdrops.clear()

		await this.logAccess(actor, "publish_document_revision", committed.accessId, {
			revisionId: ctx.revision.id,
			projectIds: committed.projectIds,
			fromAccessId: ctx.base.access.id,
		}).catch(error => {
			this.log.error(
				`Corrected copy ${ctx.revision.id} published but the compliance log append failed: ${error instanceof Error ? error.message : String(error)}`
			)
		})
		this.delivery.schedule(ctx.revision.id)
		if (committed.scReuploadActIds.length > 0) {
			void this.registry
				.reuploadCorrectedActDocuments(committed.scReuploadActIds)
				.catch(error =>
					this.log.warn(
						`SC re-upload kick failed: ${error instanceof Error ? error.message : String(error)}`
					)
				)
		}
		return {
			accessId: committed.accessId,
			verificationCode: formatVerificationCode(verificationCode),
			sha256,
			revisionNumber: ctx.revision.revisionNumber,
			platformSealed: sealed.platformSealed,
			scReupload: committed.scReuploadActIds.length > 0,
			passwordRotated: !password,
		}
	}

	async retryScReupload(projectId: string, actor: RevisionActor): Promise<RetryScReuploadResult> {
		const { project, access } = await this.revisableHead(projectId)
		const documentFileObjectId = access.documentFileObjectId ?? project.documentFileObjectId
		const acts = await db
			.select({ id: registryActs.id, scUploadStatus: registryActs.scUploadStatus })
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, project.enpUserId),
					like(registryActs.description, `%qlegal-file:${documentFileObjectId}%`)
				)
			)
		const ids = acts.filter(act => isScReuploadStatus(act.scUploadStatus)).map(act => act.id)
		await this.logAccess(actor, "edit_document_revision", access.id, {
			projectId,
			step: "retry_sc_reupload",
		})
		return this.registry.reuploadCorrectedActDocuments(ids)
	}

	// ---------------------------------------------------------------- binary

	async backdropPdf(revisionId: string, actor: RevisionActor): Promise<Uint8Array> {
		const ctx = await this.draftContext(revisionId)
		await this.logAccess(actor, "view_document_revision", ctx.base.access.id, {
			revisionId,
			view: "backdrop",
		})
		return (await this.backdropFor(ctx, parseOverrides(ctx.revision.overrides))).backdrop
	}

	async previewPdf(revisionId: string, actor: RevisionActor): Promise<Uint8Array> {
		this.assertPreviewBudget(actor.userId)
		const ctx = await this.draftContext(revisionId)
		await this.logAccess(actor, "view_document_revision", ctx.base.access.id, {
			revisionId,
			view: "preview",
		})
		const composed = await composeRevision({
			base: ctx.base,
			sources: ctx.sources,
			overrides: parseOverrides(ctx.revision.overrides),
			mode: "preview",
			revisionNumber: ctx.revision.revisionNumber,
		})
		return composed.bytes
	}

	async streamVersionPdf(
		projectId: string,
		accessId: string,
		actor: RevisionActor,
		res: Response,
		download: boolean
	): Promise<void> {
		const { access: head } = await this.revisableHead(projectId)
		const rootId = head.rootAccessId ?? head.id
		const [version] = await db
			.select()
			.from(qsignDocumentAccess)
			.where(
				and(
					eq(qsignDocumentAccess.id, accessId),
					or(eq(qsignDocumentAccess.id, rootId), eq(qsignDocumentAccess.rootAccessId, rootId))
				)
			)
			.limit(1)
		if (!version) notFound("Version not found.")
		await this.logAccess(actor, "view_document_revision", version.id, {
			projectId,
			view: "version_pdf",
		})
		await this.files.pipeStoredFileToResponse(version.notarizedFileObjectId, res, {
			download,
			filename: `${formatVerificationCode(version.verificationCode)}.pdf`,
		})
	}

	// ---------------------------------------------------------------- internals

	/**
	 * A sealed QSign project and the access row of its current version; 404 otherwise. A linked
	 * project (shared package) is canonicalized to `access.primaryQuicksignProjectId`, so drafts,
	 * publish and retries always operate on the one canonical package.
	 */
	private async revisableHead(
		projectId: string,
		canonical = false
	): Promise<{ project: RevisionProject; access: QsignDocumentAccessRow }> {
		const [project] = await db
			.select({
				id: quicksignProjects.id,
				title: quicksignProjects.title,
				enpUserId: quicksignProjects.enpUserId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				signingMode: quicksignProjects.signingMode,
				appointmentId: quicksignProjects.appointmentId,
				signingProvider: quicksignProjects.signingProvider,
				sealedAt: quicksignProjects.sealedAt,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (
			!project ||
			project.signingProvider !== "qsign" ||
			!project.sealedAt ||
			!project.notarizedFileObjectId
		) {
			notFound()
		}
		const access = await findQsignDocumentAccessForProject(project.id)
		if (!access) {
			conflict(
				"This document was sealed before QS codes existed and can't be corrected here.",
				"NOT_REVISABLE"
			)
		}
		if (access.primaryQuicksignProjectId !== project.id) {
			if (canonical) notFound()
			return this.revisableHead(access.primaryQuicksignProjectId, true)
		}
		return { project, access }
	}

	private async openDraft(projectId: string): Promise<RevisionRow | null> {
		const [draft] = await db
			.select()
			.from(notarizedDocumentRevisions)
			.where(
				and(
					eq(notarizedDocumentRevisions.primaryQuicksignProjectId, projectId),
					eq(notarizedDocumentRevisions.status, "draft")
				)
			)
			.limit(1)
		return draft ?? null
	}

	/** The base version's snapshot, backfilled now when the script hasn't reached it (§2.6). */
	private async snapshotFor(access: QsignDocumentAccessRow): Promise<LoadedSnapshot> {
		let row = await findRenderSnapshot(access.id)
		if (!row) {
			await backfillRenderSnapshot(access)
			row = await findRenderSnapshot(access.id)
		}
		if (!row) notFound("The certificate data for this document could not be rebuilt.")
		return snapshotFromRow(row)
	}

	private async draftContext(revisionId: string) {
		const [revision] = await db
			.select()
			.from(notarizedDocumentRevisions)
			.where(eq(notarizedDocumentRevisions.id, revisionId))
			.limit(1)
		if (!revision) notFound("Draft not found.")
		if (revision.status !== "draft") {
			conflict("This draft is no longer open.", "DRAFT_STALE")
		}
		const { project, access } = await this.revisableHead(revision.primaryQuicksignProjectId)
		if (access.id !== revision.baseAccessId) {
			conflict("A newer version was published. Start a new correction.", "REVISION_BASE_STALE")
		}
		const snapshot = await this.snapshotFor(access)
		const base: RevisionBase = { project, access, snapshot }
		const documentFileObjectId = access.documentFileObjectId ?? project.documentFileObjectId
		const [sources, act, originalCode] = await Promise.all([
			loadRevisionSources(this.files, base),
			this.enbAct(project.enpUserId, documentFileObjectId),
			access.rootAccessId
				? db
						.select({ code: qsignDocumentAccess.verificationCode })
						.from(qsignDocumentAccess)
						.where(eq(qsignDocumentAccess.id, access.rootAccessId))
						.limit(1)
						.then(rows => rows[0]?.code ?? access.verificationCode)
				: Promise.resolve(access.verificationCode),
		])
		return {
			revision,
			base,
			sources,
			documentFileObjectId,
			originalCode: formatVerificationCode(originalCode),
			voided: act?.completionStatus === "void",
			scSynced: Boolean(
				act &&
				(act.scStatus === "synced" ||
					act.scStatus === "approved" ||
					(act.scExternalRef && act.scEnvironment !== "stub"))
			),
			enbPartyNames: publicPartiesFromAct(act?.parties).map(party => party.name),
			liveNrid: sources.liveNotarialRegistryId,
		}
	}

	private diffFor(
		ctx: { base: RevisionBase; sources: RevisionSources },
		overrides: RevisionOverrides
	) {
		const before = ctx.base.snapshot.input.notarialRegistryId ?? null
		const after = ctx.sources.liveNotarialRegistryId ?? before
		return computeRevisionDiff({
			base: ctx.base.snapshot,
			overrides,
			system: before !== after ? [{ field: "notarialRegistryId", before, after }] : [],
		})
	}

	private nameWarnings(
		ctx: { enbPartyNames: string[]; base: RevisionBase },
		overrides: RevisionOverrides
	) {
		return enbNameMismatchWarnings({
			correctedNames: overrides.affiants
				.filter(affiant => affiant.fullName !== undefined)
				.filter(
					affiant => affiant.fullName !== ctx.base.snapshot.input.affiants[affiant.index]?.fullName
				)
				.map(affiant => ({ index: affiant.index, fullName: affiant.fullName! })),
			enbPartyNames: ctx.enbPartyNames,
		})
	}

	private assertRenderable(
		ctx: { base: RevisionBase; sources: RevisionSources },
		overrides: RevisionOverrides
	) {
		try {
			effectiveRenderInput(ctx.base, ctx.sources, overrides)
		} catch (error) {
			if (error instanceof RangeError)
				throw new ORPCError("BAD_REQUEST", { message: error.message })
			throw new ORPCError("BAD_REQUEST", {
				message: "A signer's name can't be empty on the certificate.",
			})
		}
	}

	/**
	 * Backdrop bytes and page geometry. They depend on the base, the text-field choice and the
	 * signer edits (the certificate prints the corrected names/IDs live in the editor).
	 */
	private async backdropFor(
		ctx: { base: RevisionBase; sources: RevisionSources; revision: RevisionRow },
		overrides: RevisionOverrides
	) {
		const key = backdropCacheKey(
			ctx.base.access.id,
			revisionPrintsTextFields(ctx.base, overrides),
			overrides.affiants
		)
		const cached = this.backdrops.get(key)
		if (cached) return cached
		const composed = await composeRevision({
			base: ctx.base,
			sources: ctx.sources,
			overrides,
			mode: "backdrop",
			revisionNumber: ctx.revision.revisionNumber,
		})
		const entry = { pages: await revisionPages(composed), backdrop: composed.bytes }
		if (this.backdrops.size >= PAGE_CACHE_MAX) {
			const oldest = this.backdrops.keys().next().value
			if (oldest !== undefined) this.backdrops.delete(oldest)
		}
		this.backdrops.set(key, entry)
		return entry
	}

	private assertPreviewBudget(userId: string) {
		const now = Date.now()
		const hits = (this.previewHits.get(userId) ?? []).filter(at => now - at < 60_000)
		if (hits.length >= PREVIEW_LIMIT_PER_MINUTE) {
			throw new ORPCError("TOO_MANY_REQUESTS", {
				message: "Too many previews. Wait a minute and try again.",
			})
		}
		hits.push(now)
		this.previewHits.set(userId, hits)
	}

	private async enbAct(enpUserId: string, documentFileObjectId: string) {
		const [act] = await db
			.select({
				id: registryActs.id,
				actType: registryActs.actType,
				entryNumber: registryActs.entryNumber,
				parties: registryActs.parties,
				completionStatus: registryActs.completionStatus,
				scStatus: registryActs.scStatus,
				scUploadStatus: registryActs.scUploadStatus,
				scUploadError: registryActs.scUploadError,
				scExternalRef: registryActs.scExternalRef,
				scEnvironment: registryActs.scEnvironment,
			})
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, enpUserId),
					like(registryActs.description, `%qlegal-file:${documentFileObjectId}%`)
				)
			)
			.orderBy(desc(registryActs.updatedAt))
			.limit(1)
		if (!act) return null
		const nrid = act.scExternalRef?.split("|", 1)[0]?.trim() || null
		return {
			...act,
			nrid: act.scEnvironment !== "stub" && nrid?.toUpperCase().startsWith("NRID-") ? nrid : null,
		}
	}

	private async enpName(enpUserId: string): Promise<string> {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return row ? enpDisplayName(row) : "Electronic Notary Public"
	}

	private async enpSubOrg(enpUserId: string): Promise<string> {
		const [row] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!row?.subOrgId) {
			throw new ORPCError("UNPROCESSABLE_CONTENT", {
				message: "The notary's profile has no organization, so the copy can't be stored.",
			})
		}
		return row.subOrgId
	}

	private logAccess(
		actor: RevisionActor,
		action: AccessAction,
		targetId: string,
		context: Record<string, unknown>
	) {
		return this.accessLog.append({
			actorUserId: actor.userId,
			actorRole: actor.role,
			action,
			targetType: "qsign_document_access",
			targetId,
			context,
		})
	}
}

function parseOverrides(value: unknown): RevisionOverrides {
	return RevisionOverridesSchema.parse(value ?? {})
}

/** Client-supplied overrides: a schema failure is a 400 with the first issue, not a 500. */
function parseOverridesInput(value: unknown): RevisionOverrides {
	const parsed = RevisionOverridesSchema.safeParse(value ?? {})
	if (!parsed.success) {
		const issue = parsed.error.issues[0]
		throw new ORPCError("BAD_REQUEST", {
			message: issue ? `Invalid changes: ${issue.message}` : "Invalid changes.",
		})
	}
	return parsed.data
}

function revisionDto(row: RevisionRow): NotarizedRevision {
	return {
		revisionId: row.id,
		projectId: row.primaryQuicksignProjectId,
		revisionNumber: row.revisionNumber,
		status: row.status,
		draftVersion: row.draftVersion,
	}
}

function scUploadStatusOf(
	value: string | null | undefined
): NotarizedDocumentRow["scUploadStatus"] {
	switch (value) {
		case "pending":
		case "uploaded":
		case "failed":
		case "missing_pdf":
		case "reupload_pending":
		case "reupload_failed":
			return value
		default:
			return null
	}
}

/** T-015 L5: backdrop cache key, including the signer edits so certificate names refresh. */
export function backdropCacheKey(
	accessId: string,
	printsTextFields: boolean,
	affiants: RevisionOverrides["affiants"]
): string {
	const edits = [...affiants]
		.sort((a, b) => a.index - b.index)
		.map(row => canonicalRevisionDiffJson(row))
		.join(",")
	const digest = createHash("sha256").update(edits, "utf8").digest("hex").slice(0, 16)
	return `${accessId}:${printsTextFields}:${digest}`
}
