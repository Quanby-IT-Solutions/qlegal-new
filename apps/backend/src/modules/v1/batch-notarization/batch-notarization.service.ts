import {
	BadRequestException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"
import PizZip from "pizzip"

import {
	appointmentDocuments,
	appointments,
	batchSealingJobs,
	clientBillingAccounts,
	clientProfiles,
	documentReviewRequestFiles,
	documentReviewRequests,
	enterpriseCategoryLayoutPresets,
	fileObjects,
	fileScanJobs,
	meetingSignatureRequests,
	registryActs,
	signingDocumentFields,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { buildDocumentStorageKey, safeOriginalFileName } from "../files/document-storage-key"
import { FILE_STORAGE_ADAPTER, type FileStorageAdapter } from "../files/file-storage.adapter"
import { QsignSigningService } from "../qsign-signing/qsign-signing.service"
import { BatchSealingWorker } from "./batch-sealing.worker"
import {
	detectLayoutOutliers,
	projectFieldsForPage,
	resolveTargetPage,
	type LayoutOutlierFlag,
	type PageAnchorMode,
	type TargetDocumentPageInfo,
	type TemplateFieldSpec,
} from "./lib/batch-layout-anchoring"
import { buildBatchManifestCsv, type BatchManifestRow } from "./lib/batch-manifest-csv"
import {
	BATCH_DOCUMENT_CATEGORIES,
	BATCH_MAX_FILE_BYTES,
	BATCH_MAX_FILES,
	BATCH_MAX_TOTAL_BYTES,
	normalizeDocumentCategory,
	suggestDocumentCategory,
	summarizeCategoryCounts,
} from "./lib/document-category"

export interface SessionActor {
	userId: string
	sessionId: string | null
	role: string
	subOrgId: string | null
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
	}
	return Buffer.concat(chunks)
}

@Injectable()
export class BatchNotarizationService {
	private readonly log = new Logger(BatchNotarizationService.name)

	constructor(
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter,
		private readonly qsignSigning: QsignSigningService,
		private readonly batchSealingWorker: BatchSealingWorker
	) {}

	private async resolveActorSubOrgId(actor: SessionActor): Promise<string> {
		if (actor.subOrgId) return actor.subOrgId
		const [profile] = await db
			.select({ subOrgId: clientProfiles.subOrgId, firmSubOrgId: clientProfiles.firmSubOrgId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, actor.userId))
			.limit(1)
		const resolved = profile?.firmSubOrgId ?? profile?.subOrgId
		if (!resolved) {
			throw new BadRequestException("Account is not linked to a workspace organization")
		}
		return resolved
	}

	/**
	 * Step 1a: Generate up to 100 direct-to-S3 presigned PUT URLs (up to 1 GB aggregate, 25 MB/file).
	 * Completely bypasses the 60/hr single-file FilesController rate limit and 25/50 MB cap.
	 */
	async presignBatchUploads(
		actor: SessionActor,
		files: { filename: string; sizeBytes: number; contentType?: string }[]
	) {
		if (!Array.isArray(files) || files.length === 0) {
			throw new BadRequestException("Provide at least 1 PDF file")
		}
		if (files.length > BATCH_MAX_FILES) {
			throw new BadRequestException(`Batch upload supports up to ${BATCH_MAX_FILES} PDFs per batch`)
		}
		let totalBytes = 0
		for (const f of files) {
			const size = Number(f.sizeBytes ?? 0)
			if (!Number.isFinite(size) || size <= 0) {
				throw new BadRequestException(`Invalid file size for ${f.filename}`)
			}
			if (size > BATCH_MAX_FILE_BYTES) {
				throw new BadRequestException(
					`${f.filename} exceeds the 25 MB per-file limit for batch uploads`
				)
			}
			totalBytes += size
		}
		if (totalBytes > BATCH_MAX_TOTAL_BYTES) {
			throw new BadRequestException("Batch total exceeds the 1 GB aggregate upload ceiling")
		}

		const subOrgId = await this.resolveActorSubOrgId(actor)
		const descriptors = await Promise.all(
			files.map(async f => {
				const objectId = randomUUID()
				const safeName = safeOriginalFileName(f.filename)
				const s3Key = buildDocumentStorageKey({
					orgName: "EnterpriseBatch",
					personName: actor.userId.slice(0, 12),
					subOrgId,
					objectId,
					originalName: safeName,
				})
				const contentType = f.contentType?.trim() || "application/pdf"
				const putUrl = this.storage.getSignedPutUrl
					? await this.storage.getSignedPutUrl({
							bucket: "qlegal-documents",
							key: s3Key,
							subOrgId,
							contentType,
							expiresSeconds: 900,
						})
					: null
				return {
					objectId,
					filename: f.filename,
					s3Key,
					contentType,
					sizeBytes: f.sizeBytes,
					putUrl,
					suggestedCategory: suggestDocumentCategory(f.filename),
				}
			})
		)

		return {
			subOrgId,
			maxFiles: BATCH_MAX_FILES,
			maxTotalBytes: BATCH_MAX_TOTAL_BYTES,
			categories: [...BATCH_DOCUMENT_CATEGORIES],
			uploads: descriptors,
		}
	}

	/**
	 * Step 1b: Finalize direct-to-S3 uploaded PDFs: inspect page count & sha256, create file_objects,
	 * and enqueue file_scan_jobs in bulk for concurrent ClamAV scanning.
	 */
	async completeBatchUploads(
		actor: SessionActor,
		items: { objectId: string; s3Key: string; filename: string; sizeBytes: number; category?: string }[]
	) {
		if (!Array.isArray(items) || items.length === 0) {
			throw new BadRequestException("No uploaded items to register")
		}
		if (items.length > BATCH_MAX_FILES) {
			throw new BadRequestException(`Maximum ${BATCH_MAX_FILES} files per batch`)
		}
		const subOrgId = await this.resolveActorSubOrgId(actor)
		const registered: {
			fileObjectId: string
			filename: string
			sizeBytes: number
			pageCount: number
			category: string
			scanStatus: string
		}[] = []

		for (const item of items) {
			let pageCount = 1
			let sha256 = createHash("sha256").update(item.s3Key).digest("hex")
			let actualSize = item.sizeBytes
			try {
				const opened = await this.storage.openReadStream("qlegal-documents", item.s3Key)
				const buf = await streamToBuffer(opened.stream)
				actualSize = buf.byteLength
				sha256 = createHash("sha256").update(buf).digest("hex")
				const pdf = await PDFDocument.load(buf, { ignoreEncryption: true })
				pageCount = Math.max(1, pdf.getPageCount())
			} catch (err) {
				this.log.warn(`Could not inspect uploaded PDF ${item.filename}: ${err instanceof Error ? err.message : String(err)}`)
			}

			const [created] = await db
				.insert(fileObjects)
				.values({
					id: item.objectId,
					subOrgId,
					ownerUserId: actor.userId,
					bucket: "qlegal-documents",
					s3Key: item.s3Key,
					mime: "application/pdf",
					sizeBytes: actualSize,
					sha256,
					purpose: "qs_original",
				})
				.onConflictDoNothing()
				.returning({ id: fileObjects.id })

			const fileObjectId = created?.id ?? item.objectId
			await db
				.insert(fileScanJobs)
				.values({ fileObjectId, status: "queued" })
				.onConflictDoNothing()

			registered.push({
				fileObjectId,
				filename: item.filename,
				sizeBytes: actualSize,
				pageCount,
				category: normalizeDocumentCategory(item.category ?? suggestDocumentCategory(item.filename)),
				scanStatus: "queued",
			})
		}

		return { registered }
	}

	/**
	 * Step 1c: Submit the batch as a single document_review_request with up to 100 categorized files.
	 */
	async createBatchRequest(
		actor: SessionActor,
		input: {
			title: string
			note?: string | null
			enpUserId?: string | null
			notarizationType: "acknowledgment" | "jurat" | "oath_affirmation" | "copy_certification" | "signature_witnessing"
			sessionMode: "remote" | "in_person"
			documentType: string
			companyRetainerName?: string | null
			parties?: { name: string; email?: string | null; role?: "client" | "witness" }[]
			files: {
				fileObjectId: string
				displayName: string
				documentCategory?: string | null
				pageCount?: number | null
				documentType?: string | null
			}[]
		}
	) {
		if (!input.files?.length) {
			throw new BadRequestException("Batch request requires at least 1 file")
		}
		if (input.files.length > BATCH_MAX_FILES) {
			throw new BadRequestException(`Batch request supports at most ${BATCH_MAX_FILES} files`)
		}
		const subOrgId = await this.resolveActorSubOrgId(actor)
		const [reqRow] = await db
			.insert(documentReviewRequests)
			.values({
				clientUserId: actor.userId,
				enpUserId: input.enpUserId ?? null,
				workspaceSubOrgId: subOrgId,
				title: input.title.trim() || `Enterprise Batch (${input.files.length} documents)`,
				note: input.note?.trim() || null,
				companyRetainerName: input.companyRetainerName?.trim() || null,
				notarizationType: input.notarizationType,
				sessionMode: input.sessionMode,
				status: "pending",
				uploadLimitMb: 50,
			})
			.returning({ id: documentReviewRequests.id })

		if (!reqRow) throw new BadRequestException("Failed to create batch request")

		const sharedParties = (input.parties ?? []).map((p, idx) => ({
			partyIndex: idx,
			name: p.name.trim(),
			email: p.email?.trim() || null,
			role: (p.role ?? "client") as "client" | "witness",
			signedAt: null,
			signedLocation: null,
		}))

		await db.insert(documentReviewRequestFiles).values(
			input.files.map((f, idx) => ({
				reviewRequestId: reqRow.id,
				fileObjectId: f.fileObjectId,
				displayName: f.displayName.trim() || `Document-${idx + 1}.pdf`,
				documentType: (f.documentType?.trim() || input.documentType.trim() || "Notarial Document").slice(0, 120),
				documentCategory: normalizeDocumentCategory(
					f.documentCategory ?? suggestDocumentCategory(f.displayName)
				),
				pageCount: f.pageCount && f.pageCount > 0 ? Math.floor(f.pageCount) : 1,
				notarizationType: input.notarizationType,
				sortOrder: idx,
				reviewExcluded: false,
				clientSigningDetails:
					sharedParties.length > 0
						? {
								mode: "live" as const,
								partyStructure: sharedParties.length > 1 ? ("multiple" as const) : ("individual" as const),
								principalCapacity: "individual" as const,
								parties: sharedParties,
								notarizationMode: input.sessionMode,
							}
						: null,
			}))
		)

		return this.getBatchRequest(actor, reqRow.id)
	}

	/** List batch / multi-document requests accessible to this client or ENP. */
	async listBatchRequests(actor: SessionActor) {
		const isStaff = ["enp", "attorney_enp", "admin", "super_admin", "sub_org_admin"].includes(actor.role)
		const rows = await db
			.select({
				id: documentReviewRequests.id,
				title: documentReviewRequests.title,
				status: documentReviewRequests.status,
				sessionMode: documentReviewRequests.sessionMode,
				notarizationType: documentReviewRequests.notarizationType,
				quoteFeePhp: documentReviewRequests.quoteFeePhp,
				quotePaymentChannel: documentReviewRequests.quotePaymentChannel,
				approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
				quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
				workspaceSubOrgId: documentReviewRequests.workspaceSubOrgId,
				createdAt: documentReviewRequests.createdAt,
			})
			.from(documentReviewRequests)
			.where(
				isStaff
					? or(
							eq(documentReviewRequests.enpUserId, actor.userId),
							isNull(documentReviewRequests.enpUserId),
							eq(documentReviewRequests.clientUserId, actor.userId)
						)
					: eq(documentReviewRequests.clientUserId, actor.userId)
			)
			.orderBy(desc(documentReviewRequests.createdAt))
			.limit(40)

		if (rows.length === 0) return { batches: [] }

		const ids = rows.map(r => r.id)
		const fileRows = await db
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				documentCategory: documentReviewRequestFiles.documentCategory,
				pageCount: documentReviewRequestFiles.pageCount,
				reviewExcluded: documentReviewRequestFiles.reviewExcluded,
			})
			.from(documentReviewRequestFiles)
			.where(inArray(documentReviewRequestFiles.reviewRequestId, ids))

		const byReq = new Map<string, typeof fileRows>()
		for (const f of fileRows) {
			const list = byReq.get(f.reviewRequestId) ?? []
			list.push(f)
			byReq.set(f.reviewRequestId, list)
		}

		const batches = rows.map(r => {
			const files = byReq.get(r.id) ?? []
			const categories = summarizeCategoryCounts(files)
			const totalPages = files.reduce((acc, f) => acc + (f.reviewExcluded ? 0 : f.pageCount ?? 1), 0)
			return {
				...r,
				totalDocs: files.length,
				includedDocs: files.filter(f => !f.reviewExcluded).length,
				excludedDocs: files.filter(f => f.reviewExcluded).length,
				totalPages,
				categories,
			}
		})

		return { batches }
	}

	/** Fetch a single batch request with category counts, files (optionally filtered), billing options, and sealing progress. */
	async getBatchRequest(actor: SessionActor, requestId: string, categoryFilter?: string) {
		const [reqRow] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, requestId))
			.limit(1)

		if (!reqRow) throw new NotFoundException("Batch request not found")

		const isEnpOrAdmin = ["enp", "attorney_enp", "admin", "super_admin", "sub_org_admin"].includes(actor.role)
		if (reqRow.clientUserId !== actor.userId && reqRow.enpUserId !== actor.userId && !isEnpOrAdmin) {
			throw new ForbiddenException("Not authorized to view this batch request")
		}

		const files = await db
			.select({
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				displayName: documentReviewRequestFiles.displayName,
				documentType: documentReviewRequestFiles.documentType,
				documentCategory: documentReviewRequestFiles.documentCategory,
				pageCount: documentReviewRequestFiles.pageCount,
				reviewExcluded: documentReviewRequestFiles.reviewExcluded,
				reviewExcludeReason: documentReviewRequestFiles.reviewExcludeReason,
				feePhp: documentReviewRequestFiles.feePhp,
				sortOrder: documentReviewRequestFiles.sortOrder,
				sizeBytes: fileObjects.sizeBytes,
				scanStatus: fileScanJobs.status,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
			.leftJoin(fileScanJobs, eq(fileScanJobs.fileObjectId, documentReviewRequestFiles.fileObjectId))
			.where(eq(documentReviewRequestFiles.reviewRequestId, requestId))
			.orderBy(asc(documentReviewRequestFiles.sortOrder))

		const categoryCounts = summarizeCategoryCounts(files)
		const normalizedFilter = categoryFilter?.trim()
		const filteredFiles = normalizedFilter && normalizedFilter !== "ALL"
			? files.filter(f => normalizeDocumentCategory(f.documentCategory) === normalizedFilter)
			: files

		// Check active enterprise postpaid billing accounts for this client/workspace
		const billingAccounts = await db
			.select({
				id: clientBillingAccounts.id,
				status: clientBillingAccounts.status,
				workspaceSubOrgId: clientBillingAccounts.workspaceSubOrgId,
			})
			.from(clientBillingAccounts)
			.where(
				and(
					eq(clientBillingAccounts.status, "active"),
					or(
						eq(clientBillingAccounts.clientUserId, reqRow.clientUserId),
						reqRow.workspaceSubOrgId
							? eq(clientBillingAccounts.workspaceSubOrgId, reqRow.workspaceSubOrgId)
							: undefined
					)
				)
			)
			.limit(5)

		const appointmentId = reqRow.approvedAppointmentId ?? reqRow.quoteAppointmentId
		const sealStatus = appointmentId ? await this.getBatchSealStatus(actor, appointmentId).catch(() => null) : null

		const totalPages = files.reduce((sum, f) => sum + (f.reviewExcluded ? 0 : f.pageCount ?? 1), 0)
		return {
			request: {
				id: reqRow.id,
				title: reqRow.title,
				note: reqRow.note,
				status: reqRow.status,
				sessionMode: reqRow.sessionMode,
				notarizationType: reqRow.notarizationType,
				workspaceSubOrgId: reqRow.workspaceSubOrgId,
				enpUserId: reqRow.enpUserId,
				clientUserId: reqRow.clientUserId,
				quoteFeePhp: reqRow.quoteFeePhp,
				quotePaymentChannel: reqRow.quotePaymentChannel,
				quoteBillingCompanyId: reqRow.quoteBillingCompanyId,
				quoteNotes: reqRow.quoteNotes,
				appointmentId,
				createdAt: reqRow.createdAt,
			},
			summary: {
				totalDocs: files.length,
				includedDocs: files.filter(f => !f.reviewExcluded).length,
				excludedDocs: files.filter(f => f.reviewExcluded).length,
				totalPages,
			},
			categoryCounts,
			categories: [...BATCH_DOCUMENT_CATEGORIES],
			files: filteredFiles.map(f => ({
				...f,
				documentCategory: normalizeDocumentCategory(f.documentCategory),
				pageCount: f.pageCount ?? 1,
				scanStatus: f.scanStatus ?? "complete",
			})),
			postpaidBillingAccounts: billingAccounts,
			sealStatus,
		}
	}

	/** Bulk-set category on selected rows in a batch request. */
	async bulkUpdateCategory(
		actor: SessionActor,
		requestId: string,
		fileObjectIds: string[],
		category: string
	) {
		if (!fileObjectIds.length) throw new BadRequestException("Select at least 1 file")
		const normalized = normalizeDocumentCategory(category)
		await db
			.update(documentReviewRequestFiles)
			.set({ documentCategory: normalized })
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, requestId),
					inArray(documentReviewRequestFiles.fileObjectId, fileObjectIds)
				)
			)
		return this.getBatchRequest(actor, requestId)
	}

	/**
	 * Step 2a: ENP exception-based batch review — approve all clean docs or flag/exclude individual
	 * problem files without rejecting the whole batch.
	 */
	async applyReviewDecisions(
		actor: SessionActor,
		requestId: string,
		input: {
			approveAllClean?: boolean
			exclusions?: { fileObjectId: string; excluded: boolean; reason?: string | null }[]
		}
	) {
		if (!["enp", "attorney_enp", "admin", "super_admin"].includes(actor.role)) {
			throw new ForbiddenException("Only an ENP can review batch documents")
		}
		if (input.approveAllClean) {
			await db
				.update(documentReviewRequestFiles)
				.set({
					reviewExcluded: false,
					reviewExcludeReason: null,
					removedAt: null,
					removedByUserId: null,
					removedReason: null,
				})
				.where(eq(documentReviewRequestFiles.reviewRequestId, requestId))
		}
		for (const ex of input.exclusions ?? []) {
			await db
				.update(documentReviewRequestFiles)
				.set({
					reviewExcluded: ex.excluded,
					reviewExcludeReason: ex.excluded ? ex.reason?.trim() || "Flagged during ENP batch review" : null,
					removedAt: ex.excluded ? new Date() : null,
					removedByUserId: ex.excluded ? actor.userId : null,
					removedReason: ex.excluded ? ex.reason?.trim() || "Flagged during ENP batch review" : null,
				})
				.where(
					and(
						eq(documentReviewRequestFiles.reviewRequestId, requestId),
						eq(documentReviewRequestFiles.fileObjectId, ex.fileObjectId)
					)
				)
		}
		return this.getBatchRequest(actor, requestId)
	}

	/**
	 * Step 2b: Issue a single Batch Quote supporting BOTH upfront payment (PayMongo) AND
	 * existing enterprise postpaid client_billing_accounts / retainers.
	 */
	async issueBatchQuote(
		actor: SessionActor,
		requestId: string,
		input: {
			perDocumentFeePhp: number
			paymentChannel: "paymongo" | "billing_arrangement"
			billingAccountId?: string | null
			quoteNotes?: string | null
		}
	) {
		if (!["enp", "attorney_enp", "admin", "super_admin"].includes(actor.role)) {
			throw new ForbiddenException("Only an ENP can issue a batch quote")
		}
		const perDoc = Math.max(0, Math.round(input.perDocumentFeePhp))
		const [reqRow] = await db
			.select()
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, requestId))
			.limit(1)
		if (!reqRow) throw new NotFoundException("Batch request not found")

		const includedFiles = await db
			.select({ fileObjectId: documentReviewRequestFiles.fileObjectId })
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, requestId),
					eq(documentReviewRequestFiles.reviewExcluded, false)
				)
			)
		if (includedFiles.length === 0) {
			throw new BadRequestException("Cannot quote a batch with 0 included documents")
		}

		if (input.paymentChannel === "billing_arrangement" && !input.billingAccountId) {
			throw new BadRequestException("Select an active enterprise billing account for postpaid billing")
		}

		const totalFeePhp = perDoc * includedFiles.length

		await db
			.update(documentReviewRequestFiles)
			.set({ feePhp: perDoc })
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, requestId),
					eq(documentReviewRequestFiles.reviewExcluded, false)
				)
			)

		await db
			.update(documentReviewRequests)
			.set({
				enpUserId: actor.userId,
				status: "quote_sent",
				quoteSentAt: new Date(),
				quoteFeePhp: totalFeePhp,
				quotePaymentChannel: input.paymentChannel,
				quoteBillingCompanyId:
					input.paymentChannel === "billing_arrangement" ? input.billingAccountId ?? null : null,
				quoteNotes:
					input.quoteNotes?.trim() ||
					`Batch quote: ${includedFiles.length} documents × ₱${perDoc.toLocaleString("en-PH")} = ₱${totalFeePhp.toLocaleString("en-PH")}`,
			})
			.where(eq(documentReviewRequests.id, requestId))

		return this.getBatchRequest(actor, requestId)
	}

	/** Step 3a: Enterprise Category Layout Presets CRUD (per sub_org_id + category). */
	async listLayoutPresets(actor: SessionActor, subOrgId?: string, category?: string) {
		const targetSubOrg = subOrgId?.trim() || (await this.resolveActorSubOrgId(actor))
		const rows = await db
			.select()
			.from(enterpriseCategoryLayoutPresets)
			.where(
				category?.trim()
					? and(
							eq(enterpriseCategoryLayoutPresets.subOrgId, targetSubOrg),
							eq(enterpriseCategoryLayoutPresets.category, normalizeDocumentCategory(category))
						)
					: eq(enterpriseCategoryLayoutPresets.subOrgId, targetSubOrg)
			)
			.orderBy(desc(enterpriseCategoryLayoutPresets.updatedAt))
		return { presets: rows }
	}

	async saveLayoutPreset(
		actor: SessionActor,
		input: {
			subOrgId?: string
			category: string
			presetName: string
			pageAnchor: PageAnchorMode
			pageOffset?: number
			referenceWidthPt?: number
			referenceHeightPt?: number
			fields: TemplateFieldSpec[]
		}
	) {
		const targetSubOrg = input.subOrgId?.trim() || (await this.resolveActorSubOrgId(actor))
		const cat = normalizeDocumentCategory(input.category)
		const name = input.presetName.trim() || `${cat} Default`
		const [saved] = await db
			.insert(enterpriseCategoryLayoutPresets)
			.values({
				subOrgId: targetSubOrg,
				category: cat,
				presetName: name,
				pageAnchor: input.pageAnchor,
				pageOffset: Math.max(0, Math.floor(input.pageOffset ?? 0)),
				referenceWidthPt: input.referenceWidthPt ?? 612,
				referenceHeightPt: input.referenceHeightPt ?? 792,
				fieldsJson: input.fields,
				createdByUserId: actor.userId,
			})
			.onConflictDoUpdate({
				target: [
					enterpriseCategoryLayoutPresets.subOrgId,
					enterpriseCategoryLayoutPresets.category,
					enterpriseCategoryLayoutPresets.presetName,
				],
				set: {
					pageAnchor: input.pageAnchor,
					pageOffset: Math.max(0, Math.floor(input.pageOffset ?? 0)),
					referenceWidthPt: input.referenceWidthPt ?? 612,
					referenceHeightPt: input.referenceHeightPt ?? 792,
					fieldsJson: input.fields,
					updatedAt: new Date(),
				},
			})
			.returning()
		return { preset: saved }
	}

	async deleteLayoutPreset(_actor: SessionActor, presetId: string) {
		await db
			.delete(enterpriseCategoryLayoutPresets)
			.where(eq(enterpriseCategoryLayoutPresets.id, presetId))
		return { deleted: true }
	}

	/**
	 * Step 3b: "Plot once, apply to category" (or apply to all) with Last-Page anchoring
	 * and automatic page-dimension / orientation outlier flagging.
	 */
	async applyLayoutToCategory(
		actor: SessionActor,
		appointmentId: string,
		input: {
			category?: string | null
			presetId?: string | null
			sourceFileObjectId?: string | null
			pageAnchor: PageAnchorMode
			pageOffset?: number
			fields?: TemplateFieldSpec[]
			referenceWidthPt?: number
			referenceHeightPt?: number
			skipOverriddenFileIds?: string[]
		}
	) {
		let templateFields: TemplateFieldSpec[] = input.fields ?? []
		let pageAnchor: PageAnchorMode = input.pageAnchor ?? "last_page"
		let pageOffset = Math.max(0, Math.floor(input.pageOffset ?? 0))
		let refWidthPt = input.referenceWidthPt ?? 612
		let refHeightPt = input.referenceHeightPt ?? 792

		if (input.presetId) {
			const [preset] = await db
				.select()
				.from(enterpriseCategoryLayoutPresets)
				.where(eq(enterpriseCategoryLayoutPresets.id, input.presetId))
				.limit(1)
			if (!preset) throw new NotFoundException("Layout preset not found")
			templateFields = preset.fieldsJson
			pageAnchor = preset.pageAnchor
			pageOffset = preset.pageOffset
			refWidthPt = preset.referenceWidthPt
			refHeightPt = preset.referenceHeightPt
		} else if (input.sourceFileObjectId && templateFields.length === 0) {
			const existing = await db
				.select()
				.from(signingDocumentFields)
				.where(
					and(
						eq(signingDocumentFields.appointmentId, appointmentId),
						eq(signingDocumentFields.documentFileObjectId, input.sourceFileObjectId)
					)
				)
			templateFields = existing.map(f => ({
				role: f.role,
				type: f.type,
				x: f.x,
				y: f.y,
				width: f.width,
				height: f.height,
				rotation: (f.rotation as 0 | 90 | 180 | 270 | undefined) ?? 0,
				label: f.label,
			}))
		}

		if (templateFields.length === 0) {
			throw new BadRequestException("Plot at least one signature or seal field before applying to category")
		}

		const docs = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				bucket: fileObjects.bucket,
				s3Key: fileObjects.s3Key,
				documentCategory: documentReviewRequestFiles.documentCategory,
				pageCount: documentReviewRequestFiles.pageCount,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.leftJoin(
				documentReviewRequestFiles,
				eq(documentReviewRequestFiles.fileObjectId, appointmentDocuments.fileObjectId)
			)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		const targetCat = input.category?.trim()
		const skipSet = new Set(input.skipOverriddenFileIds ?? [])
		const matchingDocs = docs.filter(d => {
			if (skipSet.has(d.fileObjectId)) return false
			if (!targetCat || targetCat === "ALL") return true
			return normalizeDocumentCategory(d.documentCategory) === targetCat
		})

		const inspected: TargetDocumentPageInfo[] = []
		let appliedCount = 0

		for (const doc of matchingDocs) {
			let pageCount = doc.pageCount ?? 1
			let widthPt = refWidthPt
			let heightPt = refHeightPt
			let targetPage = resolveTargetPage(pageCount, pageAnchor, pageOffset)

			try {
				const opened = await this.storage.openReadStream(doc.bucket, doc.s3Key)
				const buf = await streamToBuffer(opened.stream)
				const pdf = await PDFDocument.load(buf, { ignoreEncryption: true })
				pageCount = Math.max(1, pdf.getPageCount())
				targetPage = resolveTargetPage(pageCount, pageAnchor, pageOffset)
				const p = pdf.getPage(targetPage - 1)
				const sz = p.getSize()
				widthPt = sz.width
				heightPt = sz.height
			} catch (err) {
				this.log.warn(`Layout inspection fallback for ${doc.fileObjectId}: ${err instanceof Error ? err.message : String(err)}`)
			}

			inspected.push({
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName ?? "Document.pdf",
				pageCount,
				targetPage,
				widthPt,
				heightPt,
			})

			const projected = projectFieldsForPage(templateFields, targetPage, { widthPt, heightPt })
			await this.qsignSigning.replaceSigningFields(
				actor.userId,
				{ kind: "meeting", appointmentId, documentFileObjectId: doc.fileObjectId },
				projected.map(f => ({
					role: f.role,
					type: f.type,
					page: f.page,
					x: f.x,
					y: f.y,
					width: f.width,
					height: f.height,
					rotation: f.rotation ?? 0,
					label: f.label ?? null,
				}))
			)
			appliedCount += 1
		}

		const outliers: LayoutOutlierFlag[] = detectLayoutOutliers(
			{ widthPt: refWidthPt, heightPt: refHeightPt },
			inspected
		)

		return {
			appliedCount,
			skippedOverrides: skipSet.size,
			pageAnchor,
			pageOffset,
			outliers,
		}
	}

	/**
	 * Step 3c: Client "Sign all" — applies the client's signature across all batch documents in one click.
	 */
	async signAllBatchDocuments(
		actor: SessionActor,
		appointmentId: string,
		input: {
			signatureType: "drawn" | "typed" | "uploaded" | "default"
			signatureValue: string
			assentVersionId: string
		}
	) {
		const docs = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		if (docs.length === 0) {
			throw new NotFoundException("No documents found for this appointment")
		}

		let signedDocs = 0
		const failures: { fileObjectId: string; error: string }[] = []

		for (const d of docs) {
			try {
				await this.qsignSigning.signAllSigningFields(actor.userId, actor.sessionId, {
					scope: { kind: "meeting", appointmentId, documentFileObjectId: d.fileObjectId },
					signatureType: input.signatureType,
					signatureValue: input.signatureValue,
					assentVersionId: input.assentVersionId,
				})
				signedDocs += 1
			} catch (err) {
				failures.push({
					fileObjectId: d.fileObjectId,
					error: err instanceof Error ? err.message : String(err),
				})
			}
		}

		return {
			totalDocs: docs.length,
			signedDocs,
			failures,
		}
	}

	/**
	 * Step 3d: ENP "Notarize & Seal Batch" — enqueues all appointment documents into the
	 * resumable Postgres SKIP LOCKED batch_sealing_jobs queue and wakes the worker.
	 */
	async enqueueBatchSeal(
		actor: SessionActor,
		appointmentId: string,
		input: { assentVersionId: string }
	) {
		if (!["enp", "attorney_enp", "admin", "super_admin"].includes(actor.role)) {
			throw new ForbiddenException("Only an ENP can seal a batch")
		}
		const docs = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		if (docs.length === 0) {
			throw new NotFoundException("No documents found to seal for this appointment")
		}

		const batchRunId = randomUUID()
		await db.insert(batchSealingJobs).values(
			docs.map(d => ({
				batchRunId,
				appointmentId,
				documentFileObjectId: d.fileObjectId,
				enpUserId: actor.userId,
				enpSessionId: actor.sessionId,
				assentVersionId: input.assentVersionId.trim(),
				status: "queued" as const,
			}))
		)

		this.batchSealingWorker.wake()
		return this.getBatchSealStatus(actor, appointmentId, batchRunId)
	}

	async getBatchSealStatus(_actor: SessionActor, appointmentId: string, batchRunId?: string) {
		let runId = batchRunId
		if (!runId) {
			const [latest] = await db
				.select({ batchRunId: batchSealingJobs.batchRunId })
				.from(batchSealingJobs)
				.where(eq(batchSealingJobs.appointmentId, appointmentId))
				.orderBy(desc(batchSealingJobs.createdAt))
				.limit(1)
			runId = latest?.batchRunId
		}
		if (!runId) {
			return { batchRunId: null, total: 0, queued: 0, processing: 0, completed: 0, failed: 0, jobs: [] }
		}

		const jobs = await db
			.select({
				id: batchSealingJobs.id,
				documentFileObjectId: batchSealingJobs.documentFileObjectId,
				status: batchSealingJobs.status,
				attempts: batchSealingJobs.attempts,
				lastError: batchSealingJobs.lastError,
				completedAt: batchSealingJobs.completedAt,
			})
			.from(batchSealingJobs)
			.where(eq(batchSealingJobs.batchRunId, runId))
			.orderBy(asc(batchSealingJobs.createdAt))

		return {
			batchRunId: runId,
			total: jobs.length,
			queued: jobs.filter(j => j.status === "queued" || j.status === "retry").length,
			processing: jobs.filter(j => j.status === "processing").length,
			completed: jobs.filter(j => j.status === "completed").length,
			failed: jobs.filter(j => j.status === "failed").length,
			jobs,
		}
	}

	async retryFailedBatchSealJobs(actor: SessionActor, appointmentId: string) {
		const status = await this.getBatchSealStatus(actor, appointmentId)
		if (!status.batchRunId) return status
		await db
			.update(batchSealingJobs)
			.set({
				status: "queued",
				attempts: 0,
				availableAt: new Date(),
				lastError: null,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(batchSealingJobs.batchRunId, status.batchRunId),
					eq(batchSealingJobs.status, "failed")
				)
			)
		this.batchSealingWorker.wake()
		return this.getBatchSealStatus(actor, appointmentId, status.batchRunId)
	}

	/** Step 4a: Build Batch Manifest CSV with Doc/Page/Book/Series & /verify/document/<code> links. */
	async buildBatchManifestCsvExport(appointmentId: string): Promise<{ filename: string; csv: string }> {
		const docs = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				documentCategory: documentReviewRequestFiles.documentCategory,
			})
			.from(appointmentDocuments)
			.leftJoin(
				documentReviewRequestFiles,
				eq(documentReviewRequestFiles.fileObjectId, appointmentDocuments.fileObjectId)
			)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		const acts = await db
			.select()
			.from(registryActs)
			.where(eq(registryActs.appointmentId, appointmentId))
			.orderBy(asc(registryActs.createdAt))

		const webBase = (process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "https://stg2.notario.ph").replace(/\/api\/.*$/, "").replace(/\/$/, "")
		const rows: BatchManifestRow[] = docs.map((d, idx) => {
			const act =
				acts.find(a => a.description?.includes(`qlegal-file:${d.fileObjectId}`)) ?? acts[idx]
			const code = act?.id ?? null
			return {
				index: idx + 1,
				filename: d.displayName ?? `Document-${idx + 1}.pdf`,
				category: normalizeDocumentCategory(d.documentCategory),
				documentNo: act?.actNumber ?? "",
				pageNo: act?.pageNo ?? "",
				bookNo: act?.bookNo ?? "",
				series: act?.executedAt ? String(new Date(act.executedAt).getFullYear()) : String(new Date().getFullYear()),
				notarizedAtIso: act?.executedAt ? new Date(act.executedAt).toISOString() : null,
				verificationCode: code,
				verificationUrl: code ? `${webBase}/verify/document/${code}` : null,
				status: act?.documentUrl ? "sealed" : "pending",
			}
		})

		return {
			filename: `notario-batch-${appointmentId.slice(0, 8)}-manifest.csv`,
			csv: buildBatchManifestCsv(rows),
		}
	}

	/** Step 4b: Download All as ZIP (all notarized PDFs + batch-manifest.csv). */
	async buildBatchZipArchive(appointmentId: string): Promise<{ filename: string; buffer: Buffer }> {
		const docs = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
				bucket: fileObjects.bucket,
				s3Key: fileObjects.s3Key,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		if (docs.length === 0) {
			throw new NotFoundException("No batch documents available for ZIP download")
		}

		const zip = new PizZip()
		const usedNames = new Set<string>()

		for (let i = 0; i < docs.length; i++) {
			const d = docs[i]!
			try {
				const opened = await this.storage.openReadStream(d.bucket, d.s3Key)
				const buf = await streamToBuffer(opened.stream)
				const base = (d.displayName ?? `document-${i + 1}.pdf`).replace(/\.pdf$/i, "")
				let entryName = `${String(i + 1).padStart(3, "0")}_${safeOriginalFileName(base)}-notarized.pdf`
				while (usedNames.has(entryName)) {
					entryName = `${String(i + 1).padStart(3, "0")}_${randomUUID().slice(0, 4)}_${safeOriginalFileName(base)}-notarized.pdf`
				}
				usedNames.add(entryName)
				zip.file(entryName, buf)
			} catch (err) {
				this.log.warn(`Skipping missing file ${d.fileObjectId} in batch ZIP: ${err instanceof Error ? err.message : String(err)}`)
			}
		}

		const manifest = await this.buildBatchManifestCsvExport(appointmentId)
		zip.file("batch-manifest.csv", manifest.csv)

		const buffer = zip.generate({ type: "nodebuffer", compression: "DEFLATE" })
		return {
			filename: `notario-batch-${appointmentId.slice(0, 8)}-notarized.zip`,
			buffer,
		}
	}
}
