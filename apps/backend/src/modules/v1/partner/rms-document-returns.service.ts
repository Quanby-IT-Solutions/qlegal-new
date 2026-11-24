import {
	ConflictException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Readable } from "node:stream"
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, notExists, or } from "drizzle-orm"
import type { Response } from "express"
import { PDFDocument } from "pdf-lib"

import {
	NOTARIO_RETURN_MAX_BYTES,
	NOTARIO_RETURN_METADATA_MAX_BYTES,
	NotarioReturnDeliverySchema,
	NotarioReturnMetadataSchema,
	NotarioReturnReceiptSchema,
	type NotarioReturnMetadata,
	type NotarioReturnReceipt,
} from "@repo/contracts"
import {
	integrationApiKeys,
	integrationUserLinks,
	partnerDocumentHandoffs,
	partnerDocumentReturnAttempts,
	partnerDocumentReturns,
	users,
} from "@repo/db/schema"

import { db, dbPool } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import {
	FILE_STORAGE_ADAPTER,
	type FileStorageAdapter,
} from "@/modules/v1/files/file-storage.adapter"
import { FilesService } from "@/modules/v1/files/files.service"

import { completedProjectJoin } from "./lib/rms-completed-project"

type Delivery = typeof partnerDocumentReturns.$inferSelect
type Handoff = typeof partnerDocumentHandoffs.$inferSelect
const bucket = "qlegal-documents" as const
const tenant = "partner-handoffs"
const maxAttempts = 10
const leaseMs = 5 * 60_000

class ReturnFailure extends Error {
	constructor(
		message: string,
		readonly hold = false
	) {
		super(message)
	}
}

function digest(bytes: Buffer) {
	return createHash("sha256").update(bytes).digest("hex")
}
async function boundedBytes(stream: Readable): Promise<Buffer> {
	const chunks: Buffer[] = []
	let length = 0
	try {
		for await (const chunk of stream) {
			const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
			length += bytes.length
			if (length > NOTARIO_RETURN_MAX_BYTES)
				throw new ReturnFailure("Final PDF exceeds the 30 MiB return limit")
			chunks.push(bytes)
		}
	} finally {
		stream.destroy()
	}
	return Buffer.concat(chunks)
}

/** Server configuration only; never follow a response Location or a submitted callback URL. */
export function returnConfiguration() {
	const target = env.DMS_NOTARIO_RETURN_URL
	const key = env.DMS_API_KEY
	if (!target || !key) return null
	const url = new URL(target)
	if (
		url.username ||
		url.password ||
		url.search ||
		url.hash ||
		url.pathname !== "/api/v1/integrations/notario/document-returns" ||
		(url.protocol !== "https:" &&
			!(
				env.NODE_ENV !== "production" &&
				url.protocol === "http:" &&
				["localhost", "127.0.0.1"].includes(url.hostname)
			))
	)
		return null
	return { url, key }
}

function retryDelay(attempts: number, retryAfter?: string | null) {
	const backoff = Math.min(30 * 60_000, 5_000 * 2 ** Math.min(attempts, 12))
	const seconds = Number(retryAfter)
	const requested = retryAfter
		? Number.isFinite(seconds)
			? seconds * 1000
			: Date.parse(retryAfter) - Date.now()
		: 0
	return Math.min(30 * 60_000, Math.max(backoff, Number.isFinite(requested) ? requested : 0))
}

@Injectable()
export class RmsDocumentReturnsService {
	private readonly logger = new Logger(RmsDocumentReturnsService.name)
	constructor(
		private readonly files: FilesService,
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter
	) {}

	/** Optional scope limits maintenance and verification to one DMS handoff. */
	async process(handoffId?: string) {
		await this.captureCompleted(handoffId)
		await this.captureMissing(handoffId)
		// PostgreSQL leases are authoritative even without Redis and survive worker restarts.
		for (let i = 0; i < 5; i++) {
			const row = await this.claim("preparing", handoffId)
			if (!row) break
			await this.prepare(row)
		}
		if (!returnConfiguration()) return
		for (let i = 0; i < 5; i++) {
			const row = await this.claim("pending", handoffId)
			if (!row) break
			await this.deliver(row)
		}
	}

	private async captureCompleted(handoffId?: string) {
		const { rows } = await dbPool.query(
			`
		select distinct on (h.id) h.id, h.notarized_file_object_id as previous_file_id,
		  q.completed_at,
		  coalesce(q.notarized_file_object_id, q.document_file_object_id) as final_file_id
		from partner_document_handoffs h
		join document_review_request_files f on f.review_request_id=h.review_request_id
		  and (f.file_object_id=h.file_object_id or f.document_key=h.file_object_id)
		${completedProjectJoin}
		where h.rms_details is not null and q.status='completed' and q.completed_at is not null
		  and (q.notarized_file_object_id is not null or
		    (q.signing_mode='pre_signed' and (nullif(trim(q.doconchain_project_uuid),'') is null or q.plot_completed_at is null)))
		  and ($1::text is null or h.id=$1)
		  and ($1::text is not null or
		    h.notarized_file_object_id is distinct from coalesce(q.notarized_file_object_id,q.document_file_object_id)
		    or h.notarized_at is null or
		    (h.return_status in ('not_ready','pending','not_configured') and (h.next_return_at is null or h.next_return_at<=now())))
		order by h.id,q.completed_at desc limit 25
	`,
			[handoffId ?? null]
		)
		for (const row of rows) {
			await dbPool.query(
				`update partner_document_handoffs
    set notarized_file_object_id=$2, notarized_at=$3, return_status='pending',next_return_at=now(),updated_at=now()
    where id=$1 and notarized_file_object_id is not distinct from $4
    and (notarized_file_object_id is distinct from $2 or notarized_at is null)`,
				[row.id, row.final_file_id, row.completed_at, row.previous_file_id]
			)
		}
	}

	/** Shared authorization for PDF and certificate delivery. */
	async assertActiveHandoff(handoffId: string) {
		await this.activeHandoff(handoffId)
	}

	private async captureMissing(handoffId?: string) {
		const rows = await db
			.select()
			.from(partnerDocumentHandoffs)
			.where(
				and(
					handoffId ? eq(partnerDocumentHandoffs.id, handoffId) : undefined,
					isNotNull(partnerDocumentHandoffs.rmsDetails),
					isNotNull(partnerDocumentHandoffs.notarizedAt),
					isNotNull(partnerDocumentHandoffs.notarizedFileObjectId),
					or(
						isNull(partnerDocumentHandoffs.nextReturnAt),
						lte(partnerDocumentHandoffs.nextReturnAt, new Date())
					),
					notExists(
						db
							.select({ id: partnerDocumentReturns.id })
							.from(partnerDocumentReturns)
							.where(
								and(
									eq(partnerDocumentReturns.handoffId, partnerDocumentHandoffs.id),
									eq(
										partnerDocumentReturns.sourceFileObjectId,
										partnerDocumentHandoffs.notarizedFileObjectId
									)
								)
							)
					)
				)
			)
			.orderBy(asc(partnerDocumentHandoffs.updatedAt))
			.limit(10)
		for (const row of rows) {
			try {
				const bytes = await this.sourceBytes(row.notarizedFileObjectId!)
				const checksum = digest(bytes)
				const id = randomUUID()
				const m = row.rmsDetails!
				const { rows: passwordRows } = await dbPool.query(
					`select q.document_password from partner_document_handoffs h
 join document_review_request_files f on f.review_request_id=h.review_request_id
 and (f.file_object_id=h.file_object_id or f.document_key=h.file_object_id)
 ${completedProjectJoin}
 where h.id=$1 and q.notarized_file_object_id=$2 limit 1`,
					[row.id, row.notarizedFileObjectId]
				)
				const metadata = NotarioReturnMetadataSchema.parse({
					pdfPassword: passwordRows[0]?.document_password || undefined,
					schemaVersion: 1,
					deliveryId: id,
					dmsDocumentId: row.externalDocumentId,
					dmsSubmissionId: m.dmsSubmissionId,
					dmsVersionId: m.dmsVersionId,
					externalOrganizationId: m.externalOrganizationId,
					externalUserId: m.externalUserId,
					connectionId: m.connectionId,
					nphUserId: m.nphUserId,
					nphDocumentId: row.id,
					// A corrected output gets a new content-addressed version, never a changed old one.
					nphArtifactId: row.id,
					nphArtifactVersion: checksum,
					checksumSha256: checksum,
					byteSize: bytes.length,
					notarizedAt: row.notarizedAt!.toISOString(),
					fileName: `${
						row.fileName
							.replace(/\.pdf$/i, "")
							.replace(/[^\w. -]/g, "_")
							.slice(0, 186) || "document"
					}-notarized.pdf`,
				})
				await db
					.insert(partnerDocumentReturns)
					.values({
						id,
						handoffId: row.id,
						sourceFileObjectId: row.notarizedFileObjectId!,
						artifactVersion: checksum,
						snapshotKey: `${tenant}/rms-returns/${id}/${checksum}.pdf`,
						metadata,
					})
					.onConflictDoNothing()
			} catch (error) {
				const message =
					error instanceof ReturnFailure
						? error.message
						: "Final artifact capture unavailable; retry scheduled"
				await db
					.update(partnerDocumentHandoffs)
					.set({
						lastReturnError: message,
						nextReturnAt: new Date(Date.now() + 30 * 60_000),
						updatedAt: new Date(),
					})
					.where(eq(partnerDocumentHandoffs.id, row.id))
				this.logger.warn(`RMS return capture ${row.id}: ${message}`)
			}
		}
	}

	private async sourceBytes(id: string) {
		const { stream } = await this.files.openDownloadStreamById(id)
		return boundedBytes(stream)
	}

	private async claim(
		stage: "preparing" | "pending",
		handoffId?: string
	): Promise<Delivery | null> {
		return db.transaction(async tx => {
			const now = new Date()
			const [row] = await tx
				.select()
				.from(partnerDocumentReturns)
				.where(
					and(
						handoffId ? eq(partnerDocumentReturns.handoffId, handoffId) : undefined,
						stage === "preparing"
							? eq(partnerDocumentReturns.status, "preparing")
							: inArray(partnerDocumentReturns.status, ["pending", "delivering"]),
						lte(partnerDocumentReturns.nextAttemptAt, now),
						or(
							isNull(partnerDocumentReturns.leaseExpiresAt),
							lte(partnerDocumentReturns.leaseExpiresAt, now)
						)
					)
				)
				.orderBy(asc(partnerDocumentReturns.nextAttemptAt))
				.limit(1)
				.for("update", { skipLocked: true })
			if (!row) return null
			if (row.leaseToken)
				await tx
					.update(partnerDocumentReturnAttempts)
					.set({
						outcome: "interrupted",
						error: "Worker lease expired; retry uses the same delivery identity",
						finishedAt: now,
					})
					.where(
						and(
							eq(partnerDocumentReturnAttempts.id, row.leaseToken),
							isNull(partnerDocumentReturnAttempts.finishedAt)
						)
					)
			if (row.attempts >= maxAttempts) {
				await tx
					.update(partnerDocumentReturns)
					.set({
						status: "failed",
						lastError: "Automatic retry limit reached; reconciliation required",
						leaseToken: null,
						leaseExpiresAt: null,
						nextAttemptAt: null,
						updatedAt: now,
					})
					.where(eq(partnerDocumentReturns.id, row.id))
				return null
			}
			const token = randomUUID()
			const [claimed] = await tx
				.update(partnerDocumentReturns)
				.set({
					status: stage === "pending" ? "delivering" : "preparing",
					attempts: row.attempts + 1,
					leaseToken: token,
					leaseExpiresAt: new Date(now.getTime() + leaseMs),
					updatedAt: now,
				})
				.where(eq(partnerDocumentReturns.id, row.id))
				.returning()
			await tx.insert(partnerDocumentReturnAttempts).values({
				id: token,
				deliveryId: row.id,
				attempt: row.attempts + 1,
				outcome: stage === "preparing" ? "preparing" : "sending",
			})
			return claimed ?? null
		})
	}

	private async prepare(row: Delivery) {
		const path = join(tmpdir(), `rms-return-${row.id}-${row.leaseToken}.pdf`)
		try {
			const metadata = NotarioReturnMetadataSchema.parse(row.metadata)
			const bytes = await this.sourceBytes(row.sourceFileObjectId)
			this.assertIntegrity(bytes, metadata)
			try {
				// Inspect the page tree only; never decrypt or re-save a digitally signed export.
				const pdf = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true })
				if (pdf.getPageCount() < 1) throw new Error("Invalid PDF")
			} catch {
				throw new ReturnFailure("Final artifact is not a readable PDF")
			}
			await writeFile(path, bytes)
			await this.storage.putObjectFromFile({
				bucket,
				key: row.snapshotKey,
				subOrgId: tenant,
				filePath: path,
				contentType: "application/pdf",
			})
			// Verify the durable private copy before publishing the outbox item. No PDF rewriting.
			await this.snapshotBytes(row)
			await this.finish(
				row,
				{
					status: "pending",
					snapshotReadyAt: new Date(),
					nextAttemptAt: new Date(),
					lastError: null,
				},
				"prepared"
			)
		} catch (error) {
			await this.failure(row, error, "preparing")
		} finally {
			await unlink(path).catch(() => undefined)
		}
	}

	private assertIntegrity(bytes: Buffer, metadata: NotarioReturnMetadata) {
		if (bytes.length !== metadata.byteSize || digest(bytes) !== metadata.checksumSha256)
			throw new ReturnFailure(
				"Final artifact changed or is corrupt; a new artifact version is required"
			)
	}
	private async snapshotBytes(row: Delivery) {
		const { stream } = await this.storage.openReadStream(bucket, row.snapshotKey)
		const bytes = await boundedBytes(stream)
		this.assertIntegrity(bytes, NotarioReturnMetadataSchema.parse(row.metadata))
		return bytes
	}

	private async activeHandoff(handoffId: string, apiKeyId?: string): Promise<Handoff> {
		const [row] = await db
			.select()
			.from(partnerDocumentHandoffs)
			.where(
				and(
					eq(partnerDocumentHandoffs.id, handoffId),
					apiKeyId ? eq(partnerDocumentHandoffs.apiKeyId, apiKeyId) : undefined,
					isNotNull(partnerDocumentHandoffs.rmsDetails)
				)
			)
			.limit(1)
		if (!row?.rmsDetails) throw new NotFoundException("Return document not found")
		const m = row.rmsDetails
		const [link] = await db
			.select({ id: integrationUserLinks.id })
			.from(integrationUserLinks)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, integrationUserLinks.apiKeyId))
			.innerJoin(users, eq(users.id, integrationUserLinks.userId))
			.where(
				and(
					eq(integrationUserLinks.id, m.connectionId!),
					eq(integrationUserLinks.apiKeyId, row.apiKeyId),
					eq(integrationUserLinks.userId, m.nphUserId!),
					eq(integrationUserLinks.externalOrganizationId, m.externalOrganizationId!),
					eq(integrationUserLinks.externalUserId, m.externalUserId!),
					eq(integrationUserLinks.source, "link_code"),
					eq(integrationUserLinks.documentUploadAllowed, true),
					isNull(integrationUserLinks.revokedAt),
					isNull(integrationApiKeys.revokedAt),
					isNull(users.deletedAt),
					or(isNull(integrationApiKeys.expiresAt), gt(integrationApiKeys.expiresAt, new Date()))
				)
			)
			.limit(1)
		if (!link || row.claimedByUserId !== m.nphUserId)
			throw new ForbiddenException("Original linked account is no longer authorized")
		return row
	}

	private async deliver(row: Delivery) {
		let statusCode: number | null = null
		let retryAfter: string | null = null
		try {
			const config = returnConfiguration()
			if (!config) throw new ReturnFailure("Return endpoint credentials are not configured", true)
			try {
				await this.activeHandoff(row.handoffId)
			} catch (error) {
				if (error instanceof ForbiddenException || error instanceof NotFoundException)
					throw new ReturnFailure("Original linked account is no longer authorized", true)
				throw error
			}
			const metadata = NotarioReturnMetadataSchema.parse(row.metadata)
			const body = JSON.stringify(metadata)
			if (Buffer.byteLength(body) > NOTARIO_RETURN_METADATA_MAX_BYTES)
				throw new ReturnFailure("Return metadata exceeds limit")
			const bytes = await this.snapshotBytes(row)
			const form = new FormData()
			form.append("metadata", body)
			form.append(
				"file",
				new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
				metadata.fileName
			)
			const response = await fetch(config.url, {
				method: "POST",
				body: form,
				redirect: "error",
				signal: AbortSignal.timeout(60_000),
				headers: {
					Authorization: `Bearer ${config.key}`,
				},
			})
			statusCode = response.status
			retryAfter = response.headers.get("retry-after")
			try {
				if (statusCode === 202 || statusCode === 408 || statusCode === 429 || statusCode >= 500)
					throw new Error("Retryable receiver response")
				if (statusCode !== 200 && statusCode !== 201)
					throw new ReturnFailure(
						`Receiver rejected return (HTTP ${statusCode})`,
						[403, 409, 410, 423].includes(statusCode)
					)
				// Bound response memory; never persist arbitrary receiver bodies or secrets in errors.
				const reader = response.body?.getReader()
				if (!reader) throw new ReturnFailure("Receiver returned no committed import receipt")
				const chunks: Uint8Array[] = []
				let size = 0
				try {
					for (;;) {
						const { done, value } = await reader.read()
						if (done) break
						size += value.length
						if (size > 16 * 1024) throw new ReturnFailure("Receiver receipt exceeds limit")
						chunks.push(value)
					}
				} finally {
					reader.releaseLock()
				}
				let receipt: NotarioReturnReceipt
				try {
					receipt = NotarioReturnReceiptSchema.parse(
						JSON.parse(Buffer.concat(chunks).toString("utf8"))
					)
				} catch {
					throw new ReturnFailure("Receiver returned an invalid committed import receipt")
				}
				if (
					receipt.deliveryId !== metadata.deliveryId ||
					receipt.dmsDocumentId !== metadata.dmsDocumentId ||
					receipt.dmsSubmissionId !== metadata.dmsSubmissionId ||
					receipt.checksumSha256 !== metadata.checksumSha256 ||
					receipt.dmsVersionId === metadata.dmsVersionId
				)
					throw new ReturnFailure("Receiver receipt does not match this return")
				await this.finish(
					row,
					{
						status: "imported",
						receipt,
						deliveredAt: new Date(),
						nextAttemptAt: null,
						lastStatusCode: statusCode,
						lastError: null,
					},
					"imported"
				)
			} finally {
				await response.body?.cancel().catch(() => undefined)
			}
		} catch (error) {
			await this.failure(row, error, "pending", statusCode, retryAfter)
		}
	}

	private async failure(
		row: Delivery,
		error: unknown,
		retryStatus: "preparing" | "pending",
		statusCode: number | null = null,
		retryAfter: string | null = null
	) {
		const permanent = error instanceof ReturnFailure
		const message = permanent
			? error.message
			: statusCode
				? `Receiver pending or unavailable (HTTP ${statusCode})`
				: "Storage or network unavailable; retry scheduled"
		const status = permanent
			? error.hold
				? "held"
				: "failed"
			: row.attempts >= maxAttempts
				? "failed"
				: retryStatus
		await this.finish(
			row,
			{
				status,
				lastError: message,
				lastStatusCode: statusCode,
				nextAttemptAt: ["held", "failed"].includes(status)
					? null
					: new Date(Date.now() + retryDelay(row.attempts, retryAfter)),
			},
			status
		)
		this.logger.warn(`RMS return ${row.id}: ${message}`)
	}

	private async finish(row: Delivery, values: Partial<Delivery>, outcome: string) {
		await db.transaction(async tx => {
			const [updated] = await tx
				.update(partnerDocumentReturns)
				.set({ ...values, leaseToken: null, leaseExpiresAt: null, updatedAt: new Date() })
				.where(
					and(
						eq(partnerDocumentReturns.id, row.id),
						eq(partnerDocumentReturns.leaseToken, row.leaseToken!)
					)
				)
				.returning()
			if (!updated) return // A stale worker may never overwrite a newer claim/receipt.
			await tx
				.update(partnerDocumentReturnAttempts)
				.set({
					outcome,
					statusCode: values.lastStatusCode ?? null,
					error: values.lastError ?? null,
					finishedAt: new Date(),
				})
				.where(eq(partnerDocumentReturnAttempts.id, row.leaseToken!))
			await tx
				.update(partnerDocumentHandoffs)
				.set({
					returnStatus:
						updated.status === "imported"
							? "succeeded"
							: ["failed", "held"].includes(updated.status)
								? "failed"
								: "pending",
					returnAttempts: updated.attempts,
					lastReturnStatusCode: updated.lastStatusCode,
					lastReturnError: updated.lastError,
					returnedAt: updated.deliveredAt,
					nextReturnAt: updated.nextAttemptAt,
					updatedAt: new Date(),
				})
				.where(
					and(
						eq(partnerDocumentHandoffs.id, row.handoffId),
						eq(partnerDocumentHandoffs.notarizedFileObjectId, row.sourceFileObjectId)
					)
				)
		})
	}

	private async findDelivery(apiKeyId: string, handoffId: string, deliveryId?: string) {
		await this.activeHandoff(handoffId, apiKeyId)
		const [row] = await db
			.select()
			.from(partnerDocumentReturns)
			.where(
				and(
					eq(partnerDocumentReturns.handoffId, handoffId),
					deliveryId ? eq(partnerDocumentReturns.id, deliveryId) : undefined
				)
			)
			.orderBy(desc(partnerDocumentReturns.createdAt))
			.limit(1)
		if (!row) throw new NotFoundException("Final return artifact is not ready")
		return row
	}

	async manifest(apiKeyId: string, handoffId: string, deliveryId?: string) {
		const row = await this.findDelivery(apiKeyId, handoffId, deliveryId)
		return NotarioReturnDeliverySchema.parse({
			metadata: row.metadata,
			status: row.status,
			attempts: row.attempts,
			nextAttemptAt: row.nextAttemptAt?.toISOString() ?? null,
			lastError: row.lastError,
			receipt: row.receipt,
		})
	}

	async retry(apiKeyId: string, handoffId: string, deliveryId: string) {
		const row = await this.findDelivery(apiKeyId, handoffId, deliveryId)
		if (["failed", "held"].includes(row.status)) {
			// An already prepared snapshot survives deletion or changes of the source artifact.
			await db.transaction(async tx => {
				const [changed] = await tx
					.update(partnerDocumentReturns)
					.set({
						status: row.snapshotReadyAt ? "pending" : "preparing",
						attempts: 0,
						nextAttemptAt: new Date(),
						lastError: null,
						updatedAt: new Date(),
					})
					.where(
						and(
							eq(partnerDocumentReturns.id, row.id),
							inArray(partnerDocumentReturns.status, ["failed", "held"])
						)
					)
					.returning({ id: partnerDocumentReturns.id })
				if (changed)
					await tx.insert(partnerDocumentReturnAttempts).values({
						id: randomUUID(),
						deliveryId: row.id,
						attempt: 0,
						outcome: "reconciliation_requested",
						finishedAt: new Date(),
					})
			})
		}
		return this.manifest(apiKeyId, handoffId, deliveryId)
	}

	async download(apiKeyId: string, handoffId: string, deliveryId: string, response: Response) {
		const row = await this.findDelivery(apiKeyId, handoffId, deliveryId)
		if (!row.snapshotReadyAt)
			throw new ConflictException("Final return artifact is still preparing")
		const bytes = await this.snapshotBytes(row)
		const metadata = NotarioReturnMetadataSchema.parse(row.metadata)
		response.setHeader("Content-Type", "application/pdf")
		response.setHeader("Content-Length", bytes.length)
		response.setHeader("Cache-Control", "private, no-store")
		response.setHeader(
			"Content-Disposition",
			`attachment; filename="${metadata.fileName.replace(/"/g, "_")}"`
		)
		response.end(bytes)
	}
}
