import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { createWriteStream } from "node:fs"
import { mkdir, stat, unlink } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { and, eq, isNull, lt } from "drizzle-orm"
import type { Express } from "express"

import { fileObjects, uploadSessions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { assertFileSizeForBucket, maxBytesForBucket } from "./file-buckets"
import { FilesService } from "./files.service"

/** The most bytes one chunk may carry. Matches the raw body parser limit in `app.config.ts`. */
export const RESUMABLE_CHUNK_MAX_BYTES = 16 * 1024 * 1024

/**
 * Where a completed upload is stored: `uploadOpenDocumentForClient` writes to the documents
 * bucket, so that bucket's cap is the most a resumable upload may declare.
 */
export const RESUMABLE_UPLOAD_BUCKET = "qlegal-documents" as const

/** The most bytes a resumable upload may declare at begin (the destination bucket's cap). */
export const RESUMABLE_UPLOAD_MAX_BYTES = maxBytesForBucket(RESUMABLE_UPLOAD_BUCKET)

/**
 * Resumable uploads for the mobile app (`/files/uploads`).
 *
 * `POST /files/for-open-upload` is one multipart POST, so a part-sent document on a slow
 * connection starts again from zero. This keeps the fragment on disk, lets the client ask
 * how much has arrived, and appends only the missing bytes.
 *
 * **Completion goes through `FilesService.uploadOpenDocumentForClient`.** The assembled
 * fragment is handed over as an `Express.Multer.File`, so it meets the same MIME checks,
 * size limits, storage-key derivation, sanitising and virus-scan job as a single-shot
 * open-pool upload.
 */
@Injectable()
export class ResumableUploadsService {
	constructor(private readonly files: FilesService) {}

	/** Where fragments live: under the temp directory multer already writes to. */
	static readonly fragmentDir = path.join(os.tmpdir(), "qlegal-uploads")

	/** An unfinished fragment older than this is removed by `purgeAbandoned`. */
	static readonly abandonedAfterMs = 24 * 60 * 60 * 1000

	async begin(args: {
		userId: string
		filename: string
		mime: string
		totalBytes: number
	}): Promise<{ uploadId: string; receivedBytes: number }> {
		if (!Number.isSafeInteger(args.totalBytes) || args.totalBytes <= 0) {
			throw new BadRequestException("`totalBytes` must be a positive integer")
		}
		// Refused before any byte arrives: a declared size the destination bucket would reject
		// at completion is not worth receiving (413, as the single-shot upload answers).
		assertFileSizeForBucket(RESUMABLE_UPLOAD_BUCKET, args.totalBytes)
		await mkdir(ResumableUploadsService.fragmentDir, { recursive: true })
		// Only the extension is kept from the client's name; the path itself is ours.
		const ext = path.extname(path.basename(args.filename)).replace(/[^.a-zA-Z0-9]/g, "") || ".bin"
		const tempPath = path.join(ResumableUploadsService.fragmentDir, `${randomUUID()}${ext}`)
		const now = new Date()

		const [row] = await db
			.insert(uploadSessions)
			.values({
				userId: args.userId,
				filename: args.filename,
				mime: args.mime,
				totalBytes: args.totalBytes,
				receivedBytes: 0,
				tempPath,
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: uploadSessions.id })

		return { uploadId: row!.id, receivedBytes: 0 }
	}

	/** How much has arrived: the offset a resuming client continues from. */
	async status(
		userId: string,
		uploadId: string
	): Promise<{ uploadId: string; receivedBytes: number; totalBytes: number }> {
		const session = await this.own(userId, uploadId)
		return {
			uploadId: session.id,
			receivedBytes: session.receivedBytes,
			totalBytes: session.totalBytes,
		}
	}

	/**
	 * Appends a chunk at `offset`.
	 *
	 * **The offset must match what the server already holds**, checked under a row lock so
	 * two concurrent appends cannot both pass the check. A mismatch is refused with the real
	 * count so the client can continue from it rather than start again.
	 */
	async append(
		userId: string,
		uploadId: string,
		offset: number,
		chunk: Buffer
	): Promise<{ receivedBytes: number }> {
		return db.transaction(async tx => {
			const [session] = await tx
				.select()
				.from(uploadSessions)
				.where(and(eq(uploadSessions.id, uploadId), eq(uploadSessions.userId, userId)))
				.limit(1)
				.for("update")
			if (!session) throw new NotFoundException("Upload session was not found")
			if (session.completedFileObjectId) {
				throw new BadRequestException("This upload has already been completed")
			}
			if (offset !== session.receivedBytes) {
				throw new BadRequestException(
					`Offset ${offset} does not continue this upload; it holds ${session.receivedBytes} bytes`
				)
			}
			if (chunk.length === 0) throw new BadRequestException("Chunk is empty")
			if (chunk.length > RESUMABLE_CHUNK_MAX_BYTES) {
				throw new BadRequestException("Chunk is too large")
			}
			if (session.receivedBytes + chunk.length > session.totalBytes) {
				throw new BadRequestException("Chunk would exceed the declared total")
			}

			await new Promise<void>((resolve, reject) => {
				const stream = createWriteStream(session.tempPath, { flags: "a" })
				stream.on("error", reject)
				stream.on("finish", resolve)
				stream.end(chunk)
			})

			// The count that matters is what is on disk, which the next chunk appends after.
			const written = await stat(session.tempPath)
			await tx
				.update(uploadSessions)
				.set({ receivedBytes: written.size, updatedAt: new Date() })
				.where(eq(uploadSessions.id, uploadId))
			return { receivedBytes: written.size }
		})
	}

	/**
	 * Turns a complete fragment into a file object. Idempotent: a retried completion returns
	 * the file it already made, with the mime type that was stored.
	 */
	async complete(
		userId: string,
		uploadId: string,
		activeContext?: "personal" | "firm" | null
	): Promise<{ fileObjectId: string; mimeType: string }> {
		const session = await this.own(userId, uploadId)
		if (session.completedFileObjectId) {
			return {
				fileObjectId: session.completedFileObjectId,
				mimeType: await this.storedMime(session.completedFileObjectId, session.mime),
			}
		}

		const written = await stat(session.tempPath).catch(() => null)
		if (!written) throw new NotFoundException("The upload fragment is no longer available")
		if (written.size !== session.totalBytes) {
			throw new BadRequestException(
				`Upload is incomplete: ${written.size} of ${session.totalBytes} bytes`
			)
		}

		const file = {
			fieldname: "file",
			originalname: session.filename,
			encoding: "7bit",
			mimetype: session.mime,
			size: written.size,
			destination: path.dirname(session.tempPath),
			filename: path.basename(session.tempPath),
			path: session.tempPath,
		} as Express.Multer.File

		const result = await this.files.uploadOpenDocumentForClient({ userId, activeContext, file })

		await db
			.update(uploadSessions)
			.set({ completedFileObjectId: result.fileObjectId, updatedAt: new Date() })
			.where(eq(uploadSessions.id, uploadId))

		return {
			fileObjectId: result.fileObjectId,
			mimeType: await this.storedMime(result.fileObjectId, session.mime),
		}
	}

	/** Removes fragments nobody finished. Completed sessions are kept as the upload record. */
	async purgeAbandoned(now: Date = new Date()): Promise<number> {
		const cutoff = new Date(now.getTime() - ResumableUploadsService.abandonedAfterMs)
		const stale = await db
			.select()
			.from(uploadSessions)
			.where(
				and(isNull(uploadSessions.completedFileObjectId), lt(uploadSessions.updatedAt, cutoff))
			)

		for (const session of stale) {
			// Best-effort: one undeletable fragment must not leave every later one behind.
			await unlink(session.tempPath).catch(() => undefined)
			await db.delete(uploadSessions).where(eq(uploadSessions.id, session.id))
		}
		return stale.length
	}

	private async storedMime(fileObjectId: string, fallback: string): Promise<string> {
		const [stored] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, fileObjectId))
			.limit(1)
		return stored?.mime ?? fallback
	}

	/** The session, if it is this user's. Someone else's is not found, not forbidden. */
	private async own(userId: string, uploadId: string) {
		const [session] = await db
			.select()
			.from(uploadSessions)
			.where(and(eq(uploadSessions.id, uploadId), eq(uploadSessions.userId, userId)))
			.limit(1)
		if (!session) throw new NotFoundException("Upload session was not found")
		return session
	}
}
