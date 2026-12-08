import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	GoneException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
	PayloadTooLargeException,
	UnauthorizedException,
} from "@nestjs/common"
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto"
import { createWriteStream } from "node:fs"
import { readFile, unlink } from "node:fs/promises"
import * as os from "node:os"
import { extname, join } from "node:path"
import { pipeline } from "node:stream/promises"
import { and, desc, eq, gt, inArray, isNotNull, isNull, lte, notLike, or, sql } from "drizzle-orm"
import type { Express, Response } from "express"
import { z } from "zod"

import type {
	CreateDocumentReviewRequest,
	PartnerDocument,
	PartnerDocumentSessionMode,
	PartnerHandoff,
	PartnerHandoffSubmitResult,
} from "@repo/contracts"
import {
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
	fileObjects,
	integrationApiKeys,
	integrationUserLinks,
	partnerDocumentHandoffs,
	quicksignProjects,
	users,
} from "@repo/db/schema"

import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"
import { decryptEnvelopeString } from "@/common/security/envelope-encryption"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import { DocumentReviewRequestsService } from "@/modules/v1/document-review-requests/document-review-requests.service"
import { hashPartnerSecret } from "@/modules/v1/external-api/lib/integration-api-key"
import { safeOriginalFileName } from "@/modules/v1/files/document-storage-key"
import {
	assertMimeAllowedForPurpose,
	MEETING_DOCUMENT_REQUEST_MAX_BYTES,
} from "@/modules/v1/files/file-buckets"
import {
	FILE_STORAGE_ADAPTER,
	type FileStorageAdapter,
} from "@/modules/v1/files/file-storage.adapter"
import { FilesService } from "@/modules/v1/files/files.service"
import { nextBackoffMs } from "@/modules/v1/partner-webhooks/partner-webhooks.service"

import {
	assertRmsHandoffUsable,
	findAttachedReviewRequestId,
	findUserVisibleHandoff,
	notFoundHandoff,
} from "./lib/rms-handoff"
import { RmsDocumentReturnsService } from "./rms-document-returns.service"
import { RmsDocumentStatusService, rmsWebUrl } from "./rms-document-status.service"

const HANDOFF_TOKEN_PREFIX = "qlh_"
const HANDOFF_TTL_MS = 7 * 24 * 60 * 60 * 1000
/** Storage "tenant" prefix for files staged before a user claims them. */
const STAGING_PREFIX = "partner-handoffs"
const STAGING_BUCKET = "qlegal-documents" as const
const MAX_RETURN_ATTEMPTS = 10
const RETURN_TIMEOUT_MS = 60_000
const MAX_ERROR_LENGTH = 500

type HandoffRow = typeof partnerDocumentHandoffs.$inferSelect

export interface CreatePartnerDocumentFields {
	dmsDocumentId?: unknown
	title?: unknown
	note?: unknown
	sessionMode?: unknown
}

function optionalString(value: unknown, field: string, max: number): string | undefined {
	if (value === undefined || value === null || value === "") return undefined
	if (typeof value !== "string") throw new BadRequestException(`\`${field}\` must be a string`)
	const trimmed = value.trim()
	if (trimmed.length > max) throw new BadRequestException(`\`${field}\` is too long (max ${max})`)
	return trimmed || undefined
}

function parseSessionMode(value: unknown): PartnerDocumentSessionMode {
	if (value === undefined || value === null || value === "") return "remote"
	if (value === "remote" || value === "in_person") return value
	throw new BadRequestException("`sessionMode` must be `remote` or `in_person`")
}

function titleFromFileName(name: string): string {
	const base = name.slice(0, name.length - extname(name).length).trim()
	return (base || name || "Document").slice(0, 255)
}

function handoffUrlFor(token: string): string {
	return `${publicAppUrl()}/partner-handoff/${encodeURIComponent(token)}`
}

function truncate(text: string): string {
	return text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH)}…` : text
}

@Injectable()
export class PartnerDocumentsService {
	private readonly logger = new Logger(PartnerDocumentsService.name)
	@Inject(RmsDocumentReturnsService)
	private readonly rmsReturns!: RmsDocumentReturnsService

	constructor(
		private readonly files: FilesService,
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter,
		private readonly reviews: DocumentReviewRequestsService,
		private readonly notarizedPdfs: NotarizedPdfArchiveService,
		private readonly locks: DistributedLockService,
		private readonly rmsStatus: RmsDocumentStatusService
	) {}

	// ── Partner (API key) ────────────────────────────────────────────────────

	async create(
		apiKeyId: string,
		file: Express.Multer.File | undefined,
		fields: CreatePartnerDocumentFields,
		rms?: { id: string; token: string; userId: string; details: Record<string, string> }
	): Promise<PartnerDocument> {
		if (!file) throw new BadRequestException("Multipart field `file` is required")
		try {
			const dmsDocumentId = optionalString(fields.dmsDocumentId, "dmsDocumentId", 200)
			if (!dmsDocumentId) throw new BadRequestException("`dmsDocumentId` is required")
			const title =
				optionalString(fields.title, "title", 255) ?? titleFromFileName(file.originalname)
			const note = optionalString(fields.note, "note", 2000) ?? null
			const sessionMode = parseSessionMode(fields.sessionMode)
			assertMimeAllowedForPurpose("appointment_attachment", file.mimetype)
			if (file.size > MEETING_DOCUMENT_REQUEST_MAX_BYTES) {
				throw new PayloadTooLargeException("File exceeds the 15MB limit")
			}

			const id = rms?.id ?? randomUUID()
			const token = rms?.token ?? `${HANDOFF_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`
			const fileName = safeOriginalFileName(file.originalname || "document.pdf")
			const stagedS3Key = `${STAGING_PREFIX}/${apiKeyId}/${rms ? "rms/" : ""}${id}/${fileName}`
			await this.storage.putObjectFromFile({
				bucket: STAGING_BUCKET,
				key: stagedS3Key,
				subOrgId: STAGING_PREFIX,
				filePath: file.path,
				contentType: file.mimetype,
			})

			const now = new Date()
			// Keep legacy partner-link replacement separate from durable RMS submissions.
			// Sending from RMS must not expire another upload or an existing partner link.
			if (!rms) {
				await db
					.update(partnerDocumentHandoffs)
					.set({ expiresAt: now, updatedAt: now })
					.where(
						and(
							eq(partnerDocumentHandoffs.apiKeyId, apiKeyId),
							eq(partnerDocumentHandoffs.externalDocumentId, dmsDocumentId),
							isNull(partnerDocumentHandoffs.claimedByUserId),
							gt(partnerDocumentHandoffs.expiresAt, now)
						)
					)
			}

			const [row] = await db
				.insert(partnerDocumentHandoffs)
				.values({
					id,
					apiKeyId,
					rmsDetails: rms?.details,
					createdAt: rms ? now : undefined,
					claimedByUserId: rms?.userId,
					claimedAt: rms ? now : undefined,
					externalDocumentId: dmsDocumentId,
					title,
					note,
					sessionMode,
					tokenHash: hashPartnerSecret(token),
					stagedS3Key,
					fileName,
					mime: file.mimetype,
					sizeBytes: file.size,
					expiresAt: new Date(now.getTime() + HANDOFF_TTL_MS),
				})
				.returning()
			if (!row) throw new Error("Failed to create partner document")
			return this.toPartnerDocument(row, null, rms ? this.rmsUrl(token) : handoffUrlFor(token))
		} finally {
			await unlink(file.path).catch(() => undefined)
		}
	}

	private rmsUrl(token: string) {
		return `${rmsWebUrl()}/rms-handoff/${encodeURIComponent(token)}`
	}

	/** Connection-only tokens authorize staging for that client, without delegating a browser session. */
	async createRms(
		apiKeyId: string,
		userToken: string | undefined,
		file: Express.Multer.File | undefined,
		fields: CreatePartnerDocumentFields & Record<string, unknown>
	) {
		if (!file) throw new BadRequestException("PDF file is required")
		try {
			if (!userToken) throw new UnauthorizedException("Linked user token required")
			const parsed = z
				.object({
					dmsSubmissionId: z.string().uuid(),
					dmsDocumentId: z.string().min(1).max(200),
					dmsVersionId: z.string().min(1).max(200),
					externalOrganizationId: z.string().min(1).max(200),
					externalUserId: z.string().min(1).max(200),
					connectionId: z.string().min(1).max(200),
					checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
					title: z.string().trim().min(1).max(255),
					note: z.string().trim().max(2000).default(""),
				})
				.safeParse(fields)
			if (!parsed.success) throw new BadRequestException("Invalid RMS submission identity")
			const input = parsed.data
			const [link] = await db
				.select({
					id: integrationUserLinks.id,
					userId: integrationUserLinks.userId,
					source: integrationUserLinks.source,
					externalOrganizationId: integrationUserLinks.externalOrganizationId,
					externalUserId: integrationUserLinks.externalUserId,
					allowed: integrationUserLinks.documentUploadAllowed,
				})
				.from(integrationUserLinks)
				.innerJoin(users, eq(users.id, integrationUserLinks.userId))
				.where(
					and(
						eq(integrationUserLinks.apiKeyId, apiKeyId),
						eq(integrationUserLinks.tokenHash, hashPartnerSecret(userToken)),
						isNull(integrationUserLinks.revokedAt),
						isNull(users.deletedAt)
					)
				)
				.limit(1)
			if (!link) throw new UnauthorizedException("Qlegal connection is no longer active")
			if (!link.allowed || link.source !== "link_code")
				throw new ForbiddenException("Explicit document-upload consent is required")
			if (
				link.id !== input.connectionId ||
				link.externalOrganizationId !== input.externalOrganizationId ||
				link.externalUserId !== input.externalUserId
			)
				throw new ForbiddenException("RMS connection identity does not match")
			if (file.size > 15 * 1024 * 1024) throw new PayloadTooLargeException("PDF exceeds 15 MB")
			const bytes = await readFile(file.path)
			if (
				file.mimetype !== "application/pdf" ||
				!bytes.subarray(0, 1024).includes(Buffer.from("%PDF-")) ||
				createHash("sha256").update(bytes).digest("hex") !== input.checksumSha256
			)
				throw new BadRequestException("PDF integrity check failed")
			const fingerprint = JSON.stringify([
				apiKeyId,
				link.userId,
				input.dmsDocumentId,
				input.dmsVersionId,
				input.checksumSha256,
				input.externalOrganizationId,
				input.externalUserId,
				input.connectionId,
				input.title,
				input.note,
				file.originalname,
				file.size,
				file.mimetype,
			])
			const find = () =>
				db
					.select()
					.from(partnerDocumentHandoffs)
					.where(
						and(
							eq(partnerDocumentHandoffs.apiKeyId, apiKeyId),
							sql`${partnerDocumentHandoffs.rmsDetails}->>'externalOrganizationId'=${input.externalOrganizationId}`,
							sql`${partnerDocumentHandoffs.rmsDetails}->>'dmsSubmissionId'=${input.dmsSubmissionId}`
						)
					)
					.limit(1)
			const check = async (existing: HandoffRow) => {
				if (
					existing.rmsDetails?.fingerprint !== fingerprint ||
					existing.claimedByUserId !== link.userId
				)
					throw new ConflictException("Submission ID was already used for different input")
				return this.rmsStatus.receipt(apiKeyId, input.dmsSubmissionId, input.externalOrganizationId)
			}
			const result = await this.locks.withLock(
				`rms-transfer:${apiKeyId}:${input.externalOrganizationId}:${input.dmsSubmissionId}`,
				120_000,
				async () => {
					const [existing] = await find()
					if (existing) return check(existing)
					const id = randomUUID(),
						token = `qlh_${createHmac("sha256", env.BETTER_AUTH_SECRET)
							.update(id + fingerprint)
							.digest("base64url")}`
					try {
						await this.create(apiKeyId, file, fields, {
							id,
							token,
							userId: link.userId,
							details: { ...input, nphUserId: link.userId, fingerprint },
						})
					} catch (error) {
						const code =
							(error as { code?: string; cause?: { code?: string } }).code ??
							(error as { cause?: { code?: string } }).cause?.code
						if (code !== "23505") throw error
						const [accepted] = await find()
						if (!accepted) throw error
						return check(accepted)
					}
					return this.rmsStatus.receipt(
						apiKeyId,
						input.dmsSubmissionId,
						input.externalOrganizationId
					)
				}
			)
			if (!result) throw new ConflictException("Submission is processing. Retry shortly.")
			return result
		} finally {
			await unlink(file.path).catch(() => undefined)
		}
	}

	async prepareRmsUpload(
		ctx: QlegalSessionContext,
		token: string,
		notaryId?: string,
		clientUserId?: string
	) {
		const initial = await this.requireUserVisibleHandoff(ctx.userId, token)
		if (initial.claimedByUserId !== ctx.userId) throw new NotFoundException("Document not found")
		const result = await this.locks.withLock(`partner-handoff:${initial.id}`, 120_000, async () => {
			const row = await this.requireUserVisibleHandoff(ctx.userId, token)
			await assertRmsHandoffUsable(ctx.userId, row)
			const attachedReviewRequestId = await findAttachedReviewRequestId(row)
			if (attachedReviewRequestId)
				return { document: null, reviewRequestId: attachedReviewRequestId }
			if (clientUserId && (!notaryId || (ctx.role !== "secretary" && notaryId !== ctx.userId)))
				throw new BadRequestException("Select an authorized notary for the client")
			let fileObjectId = clientUserId ? null : row.fileObjectId
			// Reuse the imported file only in the same notary's storage.
			if (fileObjectId && notaryId) {
				const [matching] = await db
					.select({ id: fileObjects.id })
					.from(fileObjects)
					.innerJoin(enpProfiles, eq(enpProfiles.subOrgId, fileObjects.subOrgId))
					.where(
						and(
							eq(fileObjects.id, fileObjectId),
							eq(fileObjects.ownerUserId, ctx.userId),
							eq(enpProfiles.userId, notaryId)
						)
					)
					.limit(1)
				if (!matching) fileObjectId = null
			}
			if (fileObjectId && !notaryId) {
				const [owned] = await db
					.select({ id: fileObjects.id })
					.from(fileObjects)
					.where(and(eq(fileObjects.id, fileObjectId), eq(fileObjects.ownerUserId, ctx.userId)))
					.limit(1)
				if (!owned) fileObjectId = null
			}
			if (!fileObjectId)
				fileObjectId = await this.copyStagedFileToUser(ctx, row, notaryId, clientUserId)
			return {
				document: {
					fileObjectId,
					displayName: row.fileName,
					sizeBytes: row.sizeBytes,
					mimeType: row.mime,
				},
				reviewRequestId: null,
			}
		})
		if (!result) throw new ConflictException("Document is being attached. Try again shortly.")
		return result
	}

	async get(apiKeyId: string, id: string): Promise<PartnerDocument> {
		const row = await this.requirePartnerRow(apiKeyId, id)
		return this.toPartnerDocument(row, await this.reviewStatus(row.reviewRequestId), null)
	}

	async streamNotarized(apiKeyId: string, id: string, res: Response): Promise<void> {
		const row = await this.requirePartnerRow(apiKeyId, id)
		if (row.rmsDetails) {
			const delivery = await this.rmsReturns.manifest(apiKeyId, id)
			await this.rmsReturns.download(apiKeyId, id, delivery.metadata.deliveryId, res)
			return
		}
		if (!row.notarizedFileObjectId) {
			throw new NotFoundException("The notarized document is not ready yet")
		}
		await this.files.pipeStoredFileToResponse(row.notarizedFileObjectId, res, {
			download: true,
			filename: `${titleFromFileName(row.fileName)}-notarized.pdf`,
		})
	}

	// ── Signed-in QLegal user (handoff page) ──────────────────────────────────

	async getHandoff(userId: string, token: string): Promise<PartnerHandoff> {
		const row = await this.requireUserVisibleHandoff(userId, token)
		const [key] = await db
			.select({ name: integrationApiKeys.name })
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.id, row.apiKeyId))
			.limit(1)
		return {
			partnerName: key?.name ?? "Partner",
			title: row.title,
			note: row.note,
			fileName: row.fileName,
			sizeBytes: row.sizeBytes,
			sessionMode: row.sessionMode,
			expiresAt: row.expiresAt.toISOString(),
			reviewRequestId: row.reviewRequestId,
			expired: !row.reviewRequestId && row.expiresAt.getTime() <= Date.now(),
		}
	}

	async submitHandoff(
		ctx: QlegalSessionContext,
		token: string,
		sessionMode: PartnerDocumentSessionMode | undefined
	): Promise<PartnerHandoffSubmitResult> {
		const initial = await this.requireUserVisibleHandoff(ctx.userId, token)
		if (initial.stagedS3Key.includes("/rms/"))
			throw new BadRequestException(
				"Continue this RMS upload from Transactions to complete the document details"
			)
		if (initial.reviewRequestId) return { reviewRequestId: initial.reviewRequestId }

		const result = await this.locks.withLock(`partner-handoff:${initial.id}`, 120_000, () =>
			this.submitHandoffLocked(ctx, initial.id, sessionMode)
		)
		if (!result) {
			throw new BadRequestException("This document is already being submitted. Try again shortly.")
		}
		return result
	}

	private async submitHandoffLocked(
		ctx: QlegalSessionContext,
		id: string,
		sessionMode: PartnerDocumentSessionMode | undefined
	): Promise<PartnerHandoffSubmitResult> {
		const [row] = await db
			.select()
			.from(partnerDocumentHandoffs)
			.where(eq(partnerDocumentHandoffs.id, id))
			.limit(1)
		if (!row || (row.claimedByUserId && row.claimedByUserId !== ctx.userId)) {
			throw new NotFoundException("Document not found")
		}
		if (row.reviewRequestId) return { reviewRequestId: row.reviewRequestId }
		if (row.expiresAt.getTime() <= Date.now()) {
			throw new GoneException("This link has expired. Send the document again from the DMS.")
		}

		const now = new Date()
		await db
			.update(partnerDocumentHandoffs)
			.set({ claimedByUserId: ctx.userId, claimedAt: row.claimedAt ?? now, updatedAt: now })
			.where(eq(partnerDocumentHandoffs.id, id))

		const fileObjectId = row.fileObjectId ?? (await this.copyStagedFileToUser(ctx, row))
		const mode = sessionMode ?? row.sessionMode
		const input: CreateDocumentReviewRequest = {
			title: row.title,
			...(row.note ? { note: row.note } : {}),
			sessionMode: mode,
			hybridParticipants: [],
			signingMode: "live",
			appointmentPurpose: "notarization",
			clientRecordingRequested: false,
			documentTypeIds: [],
			documents: [{ fileObjectId, displayName: row.fileName.slice(0, 255) }],
			proposedSlots: [],
		}
		// The DMS handoff is exempt from upload location enforcement (owner decision). This bypass is
		// set here, in server code only; it is not reachable from any request header or body field.
		const review = await this.reviews.create(ctx, input, { skipUploadLocationCheck: true })

		await db
			.update(partnerDocumentHandoffs)
			.set({ reviewRequestId: review.id, sessionMode: mode, updatedAt: new Date() })
			.where(eq(partnerDocumentHandoffs.id, id))
		return { reviewRequestId: review.id }
	}

	private async copyStagedFileToUser(
		ctx: QlegalSessionContext,
		row: HandoffRow,
		notaryId?: string,
		clientUserId?: string
	): Promise<string> {
		const tmpPath = join(os.tmpdir(), `partner-handoff-${randomUUID()}${extname(row.fileName)}`)
		const { stream } = await this.storage.openReadStream(STAGING_BUCKET, row.stagedS3Key)
		await pipeline(stream, createWriteStream(tmpPath))
		// uploadOpenDocumentForClient removes the temp file when done.
		const uploadFile = {
			path: tmpPath,
			mimetype: row.mime,
			size: row.sizeBytes,
			originalname: row.fileName,
		} as Express.Multer.File
		const { fileObjectId } =
			clientUserId && notaryId
				? ctx.role === "secretary"
					? await this.files.uploadAppointmentAttachmentForNotaryOnBehalf({
							secretaryUserId: ctx.userId,
							clientUserId,
							notaryUserId: notaryId,
							file: uploadFile,
						})
					: await this.files.uploadAppointmentAttachmentForClientByEnp({
							enpUserId: ctx.userId,
							clientUserId,
							activeContext: ctx.activeContext,
							file: uploadFile,
						})
				: notaryId
					? await this.files.uploadAppointmentAttachmentForNotary({
							notaryUserId: notaryId,
							userId: ctx.userId,
							clientActiveContext: ctx.activeContext,
							file: uploadFile,
						})
					: await this.files.uploadOpenDocumentForClient({
							userId: ctx.userId,
							activeContext: ctx.activeContext,
							file: {
								path: tmpPath,
								mimetype: row.mime,
								size: row.sizeBytes,
								originalname: row.fileName,
							} as Express.Multer.File,
						})
		await db
			.update(partnerDocumentHandoffs)
			.set({ fileObjectId, updatedAt: new Date() })
			.where(eq(partnerDocumentHandoffs.id, row.id))
		return fileObjectId
	}

	// ── Background: detect notarized PDFs and push them to the partner ────────

	/** Returns how many documents were newly marked notarized and how many returns were attempted. */
	async processReturns(): Promise<{ notarized: number; returned: number }> {
		const notarized = await this.detectNotarized()
		const returned = await this.pushDueReturns()
		return { notarized, returned }
	}

	private async detectNotarized(limit = 50): Promise<number> {
		const rows = await db
			.select({
				id: partnerDocumentHandoffs.id,
				fileObjectId: partnerDocumentHandoffs.fileObjectId,
				reviewRequestId: partnerDocumentHandoffs.reviewRequestId,
				previousNotarizedFileObjectId: partnerDocumentHandoffs.notarizedFileObjectId,
				rmsDetails: partnerDocumentHandoffs.rmsDetails,
				hasReturnUrl: sql<boolean>`${integrationApiKeys.documentReturnUrl} is not null`,
			})
			.from(partnerDocumentHandoffs)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, partnerDocumentHandoffs.apiKeyId))
			.where(
				and(
					isNotNull(partnerDocumentHandoffs.reviewRequestId),
					isNotNull(partnerDocumentHandoffs.fileObjectId),
					or(
						isNull(partnerDocumentHandoffs.notarizedAt),
						isNotNull(partnerDocumentHandoffs.rmsDetails)
					)
				)
			)
			.orderBy(partnerDocumentHandoffs.updatedAt)
			.limit(limit)

		let count = 0
		for (const row of rows) {
			if (!row.fileObjectId) continue
			try {
				const artifact = await this.resolveNotarizedFile(row.fileObjectId, row.reviewRequestId!)
				const notarizedFileObjectId = artifact?.fileObjectId
				const now = new Date()
				if (!notarizedFileObjectId || notarizedFileObjectId === row.previousNotarizedFileObjectId) {
					await db
						.update(partnerDocumentHandoffs)
						.set({
							updatedAt: now,
							...(row.rmsDetails && artifact ? { notarizedAt: artifact.completedAt } : {}),
						})
						.where(eq(partnerDocumentHandoffs.id, row.id))
					continue
				}
				await db
					.update(partnerDocumentHandoffs)
					.set({
						notarizedFileObjectId,
						notarizedAt: artifact!.completedAt,
						returnStatus: row.rmsDetails || row.hasReturnUrl ? "pending" : "not_configured",
						nextReturnAt: now,
						updatedAt: now,
					})
					.where(
						and(
							eq(partnerDocumentHandoffs.id, row.id),
							row.previousNotarizedFileObjectId
								? eq(
										partnerDocumentHandoffs.notarizedFileObjectId,
										row.previousNotarizedFileObjectId
									)
								: isNull(partnerDocumentHandoffs.notarizedFileObjectId)
						)
					)
				count++
			} catch (error) {
				this.logger.warn(
					`Partner document ${row.id}: notarized check failed: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}
		return count
	}

	/** File object holding the sealed PDF for a completed notarization of `fileObjectId`, if ready. */
	private async resolveNotarizedFile(
		fileObjectId: string,
		reviewRequestId: string
	): Promise<{ fileObjectId: string; completedAt: Date } | null> {
		const reviewProjectIds = db
			.select({ id: documentReviewRequestFiles.quicksignProjectId })
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, reviewRequestId),
					or(
						eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
						eq(documentReviewRequestFiles.documentKey, fileObjectId)
					),
					isNotNull(documentReviewRequestFiles.quicksignProjectId)
				)
			)
		const [project] = await db
			.select({ id: quicksignProjects.id, completedAt: quicksignProjects.completedAt })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.status, "completed"),
					or(
						eq(quicksignProjects.documentFileObjectId, fileObjectId),
						inArray(quicksignProjects.id, reviewProjectIds)
					)
				)
			)
			.orderBy(desc(quicksignProjects.completedAt))
			.limit(1)
		if (!project?.completedAt) return null

		const bytes = await this.notarizedPdfs.awaitResolvedNotarizedPdfBytes(project.id, {
			retryDelaysMs: [0],
		})
		if (!bytes?.length) return null

		const [after] = await db
			.select({
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, project.id))
			.limit(1)
		if (after?.notarizedFileObjectId)
			return { fileObjectId: after.notarizedFileObjectId, completedAt: project.completedAt }
		// Pre-signed acts without a DocOnChain seal serve the principal's original PDF.
		if (await this.notarizedPdfs.isPreSignedQuicksignProject(project.id)) {
			return after?.documentFileObjectId
				? { fileObjectId: after.documentFileObjectId, completedAt: project.completedAt }
				: null
		}
		return null
	}

	private async pushDueReturns(limit = 20): Promise<number> {
		const now = new Date()
		const due = await db
			.select({
				row: partnerDocumentHandoffs,
				returnUrl: integrationApiKeys.documentReturnUrl,
				returnKeyEncrypted: integrationApiKeys.documentReturnApiKeyEncrypted,
			})
			.from(partnerDocumentHandoffs)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, partnerDocumentHandoffs.apiKeyId))
			.where(
				and(
					isNull(partnerDocumentHandoffs.rmsDetails),
					notLike(partnerDocumentHandoffs.stagedS3Key, "%/rms/%"),
					inArray(partnerDocumentHandoffs.returnStatus, ["pending", "not_configured"]),
					isNotNull(partnerDocumentHandoffs.notarizedFileObjectId),
					isNotNull(integrationApiKeys.documentReturnUrl),
					isNull(integrationApiKeys.revokedAt),
					or(
						isNull(partnerDocumentHandoffs.nextReturnAt),
						lte(partnerDocumentHandoffs.nextReturnAt, now)
					)
				)
			)
			.orderBy(partnerDocumentHandoffs.nextReturnAt)
			.limit(limit)

		for (const item of due) {
			await this.pushReturn(item.row, item.returnUrl!, item.returnKeyEncrypted)
		}
		return due.length
	}

	private async pushReturn(
		row: HandoffRow,
		returnUrl: string,
		returnKeyEncrypted: string | null
	): Promise<void> {
		const attempts = row.returnAttempts + 1
		let statusCode: number | null = null
		let error: string | null = null
		try {
			const bytes = await this.files.readStoredFileBuffer(row.notarizedFileObjectId!)
			const fileName = `${titleFromFileName(row.fileName)}-notarized.pdf`
			const form = new FormData()
			form.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), fileName)
			form.append("dmsDocumentId", row.externalDocumentId)
			form.append("qlegalDocumentId", row.id)
			form.append("title", row.title)
			form.append("originalFileName", row.fileName)
			form.append("notarizedAt", (row.notarizedAt ?? new Date()).toISOString())

			const headers: Record<string, string> = { "user-agent": "QLegal-DocumentReturn/1.0" }
			if (returnKeyEncrypted?.trim()) {
				const key = decryptEnvelopeString(returnKeyEncrypted, env.DATA_ENCRYPTION_KEY)
				headers.authorization = `Bearer ${key}`
				headers["x-api-key"] = key
			}
			const url = returnUrl.replaceAll(
				"{dmsDocumentId}",
				encodeURIComponent(row.externalDocumentId)
			)
			const res = await fetch(url, {
				method: "POST",
				headers,
				body: form,
				signal: AbortSignal.timeout(RETURN_TIMEOUT_MS),
				redirect: "manual",
			})
			statusCode = res.status
			if (res.status < 200 || res.status >= 300) {
				error = truncate(`HTTP ${res.status}: ${await res.text().catch(() => "")}`)
			}
		} catch (e) {
			error = truncate(e instanceof Error ? e.message : String(e))
		}

		const now = new Date()
		if (!error) {
			await db
				.update(partnerDocumentHandoffs)
				.set({
					returnStatus: "succeeded",
					returnAttempts: attempts,
					lastReturnStatusCode: statusCode,
					lastReturnError: null,
					returnedAt: now,
					nextReturnAt: null,
					updatedAt: now,
				})
				.where(eq(partnerDocumentHandoffs.id, row.id))
			return
		}
		const giveUp = attempts >= MAX_RETURN_ATTEMPTS
		this.logger.warn(`Partner document ${row.id}: return attempt ${attempts} failed: ${error}`)
		await db
			.update(partnerDocumentHandoffs)
			.set({
				returnStatus: giveUp ? "failed" : "pending",
				returnAttempts: attempts,
				lastReturnStatusCode: statusCode,
				lastReturnError: error,
				nextReturnAt: giveUp ? null : new Date(now.getTime() + nextBackoffMs(attempts)),
				updatedAt: now,
			})
			.where(eq(partnerDocumentHandoffs.id, row.id))
	}

	// ── Helpers ────────────────────────────────────────────────────────────────

	private async requirePartnerRow(apiKeyId: string, id: string): Promise<HandoffRow> {
		const [row] = await db
			.select()
			.from(partnerDocumentHandoffs)
			.where(
				and(eq(partnerDocumentHandoffs.id, id), eq(partnerDocumentHandoffs.apiKeyId, apiKeyId))
			)
			.limit(1)
		if (!row) throw new NotFoundException("Document not found")
		return row
	}

	private async requireUserVisibleHandoff(userId: string, token: string): Promise<HandoffRow> {
		const row = await findUserVisibleHandoff(userId, token)
		if (!row) throw notFoundHandoff()
		return row
	}

	private async reviewStatus(reviewRequestId: string | null): Promise<string | null> {
		if (!reviewRequestId) return null
		const [review] = await db
			.select({ status: documentReviewRequests.status })
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, reviewRequestId))
			.limit(1)
		return review?.status ?? null
	}

	private toPartnerDocument(
		row: HandoffRow,
		reviewStatus: string | null,
		handoffUrl: string | null
	): PartnerDocument {
		const status: PartnerDocument["status"] = row.notarizedAt
			? "notarized"
			: row.reviewRequestId
				? "in_progress"
				: row.expiresAt.getTime() <= Date.now()
					? "expired"
					: "awaiting_user"
		return {
			id: row.id,
			dmsDocumentId: row.externalDocumentId,
			title: row.title,
			fileName: row.fileName,
			status,
			reviewStatus,
			handoffUrl,
			expiresAt: row.expiresAt.toISOString(),
			notarizedAt: row.notarizedAt ? row.notarizedAt.toISOString() : null,
			returnStatus: row.returnStatus,
			returnedAt: row.returnedAt ? row.returnedAt.toISOString() : null,
			createdAt: row.createdAt.toISOString(),
		}
	}
}
