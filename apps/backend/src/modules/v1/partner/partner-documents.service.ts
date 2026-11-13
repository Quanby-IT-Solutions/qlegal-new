import {
	BadRequestException,
	GoneException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
	PayloadTooLargeException,
} from "@nestjs/common"
import { randomBytes, randomUUID } from "node:crypto"
import { createWriteStream } from "node:fs"
import { unlink } from "node:fs/promises"
import * as os from "node:os"
import { extname, join } from "node:path"
import { pipeline } from "node:stream/promises"
import { and, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm"
import type { Express, Response } from "express"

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
	integrationApiKeys,
	partnerDocumentHandoffs,
	quicksignProjects,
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

	constructor(
		private readonly files: FilesService,
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter,
		private readonly reviews: DocumentReviewRequestsService,
		private readonly notarizedPdfs: NotarizedPdfArchiveService,
		private readonly locks: DistributedLockService
	) {}

	// ── Partner (API key) ────────────────────────────────────────────────────

	async create(
		apiKeyId: string,
		file: Express.Multer.File | undefined,
		fields: CreatePartnerDocumentFields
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

			const id = randomUUID()
			const token = `${HANDOFF_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`
			const fileName = safeOriginalFileName(file.originalname || "document.pdf")
			const stagedS3Key = `${STAGING_PREFIX}/${apiKeyId}/${id}/${fileName}`
			await this.storage.putObjectFromFile({
				bucket: STAGING_BUCKET,
				key: stagedS3Key,
				subOrgId: STAGING_PREFIX,
				filePath: file.path,
				contentType: file.mimetype,
			})

			const now = new Date()
			// A new send for the same DMS document supersedes older links nobody opened.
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

			const [row] = await db
				.insert(partnerDocumentHandoffs)
				.values({
					id,
					apiKeyId,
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
			return this.toPartnerDocument(row, null, handoffUrlFor(token))
		} finally {
			await unlink(file.path).catch(() => undefined)
		}
	}

	async get(apiKeyId: string, id: string): Promise<PartnerDocument> {
		const row = await this.requirePartnerRow(apiKeyId, id)
		return this.toPartnerDocument(row, await this.reviewStatus(row.reviewRequestId), null)
	}

	async streamNotarized(apiKeyId: string, id: string, res: Response): Promise<void> {
		const row = await this.requirePartnerRow(apiKeyId, id)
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

	private async copyStagedFileToUser(ctx: QlegalSessionContext, row: HandoffRow): Promise<string> {
		const tmpPath = join(os.tmpdir(), `partner-handoff-${randomUUID()}${extname(row.fileName)}`)
		const { stream } = await this.storage.openReadStream(STAGING_BUCKET, row.stagedS3Key)
		await pipeline(stream, createWriteStream(tmpPath))
		// uploadOpenDocumentForClient removes the temp file when done.
		const { fileObjectId } = await this.files.uploadOpenDocumentForClient({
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
				hasReturnUrl: sql<boolean>`${integrationApiKeys.documentReturnUrl} is not null`,
			})
			.from(partnerDocumentHandoffs)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, partnerDocumentHandoffs.apiKeyId))
			.where(
				and(
					isNotNull(partnerDocumentHandoffs.reviewRequestId),
					isNotNull(partnerDocumentHandoffs.fileObjectId),
					isNull(partnerDocumentHandoffs.notarizedAt)
				)
			)
			.orderBy(partnerDocumentHandoffs.updatedAt)
			.limit(limit)

		let count = 0
		for (const row of rows) {
			if (!row.fileObjectId) continue
			try {
				const notarizedFileObjectId = await this.resolveNotarizedFile(row.fileObjectId)
				const now = new Date()
				if (!notarizedFileObjectId) {
					await db
						.update(partnerDocumentHandoffs)
						.set({ updatedAt: now })
						.where(eq(partnerDocumentHandoffs.id, row.id))
					continue
				}
				await db
					.update(partnerDocumentHandoffs)
					.set({
						notarizedFileObjectId,
						notarizedAt: now,
						returnStatus: row.hasReturnUrl ? "pending" : "not_configured",
						nextReturnAt: now,
						updatedAt: now,
					})
					.where(
						and(eq(partnerDocumentHandoffs.id, row.id), isNull(partnerDocumentHandoffs.notarizedAt))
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
	private async resolveNotarizedFile(fileObjectId: string): Promise<string | null> {
		const reviewProjectIds = db
			.select({ id: documentReviewRequestFiles.quicksignProjectId })
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
					isNotNull(documentReviewRequestFiles.quicksignProjectId)
				)
			)
		const [project] = await db
			.select({ id: quicksignProjects.id })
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
		if (!project) return null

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
		if (after?.notarizedFileObjectId) return after.notarizedFileObjectId
		// Pre-signed acts without a DocOnChain seal serve the principal's original PDF.
		if (await this.notarizedPdfs.isPreSignedQuicksignProject(project.id)) {
			return after?.documentFileObjectId ?? null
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
		const [row] = await db
			.select()
			.from(partnerDocumentHandoffs)
			.where(eq(partnerDocumentHandoffs.tokenHash, hashPartnerSecret(token)))
			.limit(1)
		if (!row || (row.claimedByUserId && row.claimedByUserId !== userId)) {
			throw new NotFoundException("Document not found")
		}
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
