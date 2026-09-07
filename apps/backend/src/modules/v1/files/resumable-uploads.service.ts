import { createWriteStream } from "node:fs"
import { mkdir, stat, unlink } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { randomUUID } from "node:crypto"

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { and, eq, isNull, lt } from "drizzle-orm"

import { fileObjects, uploadSessions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { FilesService } from "./files.service"

/**
 * Resumable uploads (BEN-5, FR-DOC-03, NFR-OFF-02).
 *
 * `POST /files/for-open-upload` is a single multipart POST with no ranged variant, so a
 * part-sent upload cannot be continued: a large document on a slow connection starts again
 * from zero, and DOC-1's upload manager says so plainly rather than implying progress was
 * kept (`WN-042`). This adds the missing half.
 *
 * **Completion goes through `FilesService.uploadMultipart`, deliberately.** The assembled
 * fragment is handed over as an `Express.Multer.File`, so it meets the same MIME checks,
 * the same size limits, the same storage-key derivation and the same virus-scan job as a
 * single-shot upload. Two upload paths with two sets of rules is how one of them ends up
 * accepting what the other rejects.
 */
@Injectable()
export class ResumableUploadsService {
	constructor(private readonly files: FilesService) {}

	/** Where fragments live. The same directory multer already writes to. */
	private static readonly fragmentDir = path.join(os.tmpdir(), "qlegal-uploads")

	/**
	 * How long an abandoned fragment is kept before [purgeAbandoned] removes it.
	 *
	 * Long enough to survive a user closing the app and coming back, short enough that a
	 * part-sent document is not sitting on a disk for a week.
	 */
	static readonly abandonedAfterMs = 24 * 60 * 60 * 1000

	async begin(args: {
		userId: string
		filename: string
		mime: string
		totalBytes: number
	}): Promise<{ uploadId: string; receivedBytes: number }> {
		if (!Number.isInteger(args.totalBytes) || args.totalBytes <= 0) {
			throw new BadRequestException("`totalBytes` must be a positive integer")
		}
		await mkdir(ResumableUploadsService.fragmentDir, { recursive: true })
		const ext = path.extname(args.filename) || ".bin"
		const tempPath = path.join(ResumableUploadsService.fragmentDir, `${randomUUID()}${ext}`)

		const [row] = await db
			.insert(uploadSessions)
			.values({
				userId: args.userId,
				filename: args.filename,
				mime: args.mime,
				totalBytes: args.totalBytes,
				receivedBytes: 0,
				tempPath,
			})
			.returning({ id: uploadSessions.id })

		return { uploadId: row!.id, receivedBytes: 0 }
	}

	/**
	 * How much has arrived — the number a resuming client continues from.
	 *
	 * This is what makes "only the missing bytes are sent" a property rather than a hope:
	 * the client asks, and sends from there.
	 */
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
	 * Appends a chunk at [offset].
	 *
	 * **The offset must match what the server already holds.** A client that could assert
	 * its own offset could assert one past a gap, and the assembled file would be quietly
	 * wrong — which for a notarised instrument is the worst kind of wrong. A mismatched
	 * offset is refused with the real one, so the client can correct itself rather than
	 * start again.
	 */
	async append(
		userId: string,
		uploadId: string,
		offset: number,
		chunk: Buffer
	): Promise<{ receivedBytes: number }> {
		const session = await this.own(userId, uploadId)
		if (session.completedFileObjectId) {
			throw new BadRequestException("This upload has already been completed")
		}
		if (offset !== session.receivedBytes) {
			throw new BadRequestException(
				`Offset ${offset} does not continue this upload; it holds ${session.receivedBytes} bytes`
			)
		}
		if (chunk.length === 0) {
			throw new BadRequestException("Chunk is empty")
		}
		if (session.receivedBytes + chunk.length > session.totalBytes) {
			// Refusing here rather than truncating: a client sending more than it declared
			// has lost track of what it is sending, and silently keeping the first part
			// would produce a file nobody can account for.
			throw new BadRequestException("Chunk would exceed the declared total")
		}

		await new Promise<void>((resolve, reject) => {
			const stream = createWriteStream(session.tempPath, { flags: "a" })
			stream.on("error", reject)
			stream.on("finish", resolve)
			stream.end(chunk)
		})

		// Re-read from disk rather than trusting the arithmetic: the count that matters is
		// the one the next chunk will be appended after.
		const written = await stat(session.tempPath)
		const receivedBytes = written.size
		await db
			.update(uploadSessions)
			.set({ receivedBytes, updatedAt: new Date() })
			.where(eq(uploadSessions.id, uploadId))

		return { receivedBytes }
	}

	/**
	 * Turns a complete fragment into a file object.
	 *
	 * The size is checked against what the client declared, because an upload that ends
	 * short is a truncated document that would otherwise be notarised.
	 */
	async complete(
		userId: string,
		uploadId: string
	): Promise<{ fileObjectId: string; mimeType: string }> {
		const session = await this.own(userId, uploadId)
		if (session.completedFileObjectId) {
			// Idempotent: a retried completion returns the file it already made rather than
			// creating a second one from a fragment that has since been deleted.
			//
			// **The mime is read from the stored row, never from `session.mime`** (`WN-222`).
			// The session records what the client declared before sending; the row records
			// what was stored after `asPdfIfWord` ran. For a converted Word document those
			// two disagree, and answering with the declared one would tell a retrying client
			// its document is still a `.docx` when the notary will open a PDF.
			const [stored] = await db
				.select({ mime: fileObjects.mime })
				.from(fileObjects)
				.where(eq(fileObjects.id, session.completedFileObjectId))
				.limit(1)
			return {
				fileObjectId: session.completedFileObjectId,
				mimeType: stored?.mime ?? session.mime,
			}
		}

		const written = await stat(session.tempPath).catch(() => null)
		if (!written) {
			throw new NotFoundException("The upload fragment is no longer available")
		}
		if (written.size !== session.totalBytes) {
			throw new BadRequestException(
				`Upload is incomplete: ${written.size} of ${session.totalBytes} bytes`
			)
		}

		const file = {
			path: session.tempPath,
			mimetype: session.mime,
			size: written.size,
			originalname: session.filename,
		} as Express.Multer.File

		// The same path a single-shot upload takes, which is what makes the assembled file
		// byte-identical rather than merely similar.
		const result = await this.files.uploadOpenDocumentForClient({ userId, file })

		await db
			.update(uploadSessions)
			.set({ completedFileObjectId: result.fileObjectId, updatedAt: new Date() })
			.where(eq(uploadSessions.id, uploadId))

		return result
	}

	/**
	 * Removes fragments nobody finished.
	 *
	 * A part-sent document is still the user's data sitting on a disk, so it does not stay
	 * there indefinitely. Completed sessions are left alone — their fragment was already
	 * unlinked by `uploadMultipart`, and the row is the only record that the upload
	 * happened.
	 */
	async purgeAbandoned(now: Date = new Date()): Promise<number> {
		const cutoff = new Date(now.getTime() - ResumableUploadsService.abandonedAfterMs)
		const stale = await db
			.select()
			.from(uploadSessions)
			.where(
				and(isNull(uploadSessions.completedFileObjectId), lt(uploadSessions.updatedAt, cutoff))
			)

		for (const session of stale) {
			// Best-effort, and it continues either way: stopping at the first undeletable
			// fragment would leave every later one behind too.
			await unlink(session.tempPath).catch(() => undefined)
			await db.delete(uploadSessions).where(eq(uploadSessions.id, session.id))
		}
		return stale.length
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
