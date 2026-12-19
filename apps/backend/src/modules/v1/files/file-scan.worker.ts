import { Logger } from "@nestjs/common"
import { and, eq, sql } from "drizzle-orm"

import { fileObjects, fileScanJobs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { ClamAvClient } from "./clamav.client"
import type { QlegalFileBucket } from "./file-buckets"
import { FileScanNotifier } from "./file-scan-notifier"
import type { FileStorageAdapter } from "./file-storage.adapter"

const MAX_ATTEMPTS = 3
const POLL_INTERVAL_MS = 1_000
const DEFAULT_SCAN_CONCURRENCY = 4

type ClaimedJob = { id: number; file_object_id: string; attempts: number }

function retryDelayMs(attempt: number): number {
	return Math.min(60_000, 1_000 * 2 ** Math.max(0, attempt - 1))
}

function errorMessage(error: unknown): string {
	return (error instanceof Error ? error.message : String(error)).slice(0, 1_000)
}

/** Durable queue consumer. It claims jobs with SKIP LOCKED so replicas never scan the same file. */
export class FileScanWorker {
	private readonly log = new Logger(FileScanWorker.name)
	private stopping = false

	constructor(
		private readonly storage: FileStorageAdapter,
		private readonly clamav: ClamAvClient,
		private readonly notifier: FileScanNotifier,
		private readonly operatorEmail = env.FILE_SCAN_OPERATOR_EMAIL,
		private readonly concurrency = DEFAULT_SCAN_CONCURRENCY
	) {}

	requestStop(): void {
		this.stopping = true
	}

	async run(): Promise<void> {
		this.log.log(`File scan worker started (concurrency=${this.concurrency})`)
		while (!this.stopping) {
			const jobs = await this.claimBatch(this.concurrency)
			if (jobs.length === 0) {
				await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
				continue
			}
			await Promise.allSettled(jobs.map(job => this.process(job)))
		}
		this.log.log("File scan worker stopped")
	}

	private async claimBatch(limit: number): Promise<ClaimedJob[]> {
		const batchSize = Math.max(1, Math.min(16, Math.floor(limit)))
		const result = await db.execute(sql`
			WITH candidate AS (
				SELECT id
				FROM file_scan_jobs
				WHERE (status IN ('queued', 'retry') AND available_at <= NOW())
					OR (status = 'processing' AND locked_at < NOW() - INTERVAL '15 minutes')
				ORDER BY available_at ASC, id ASC
				FOR UPDATE SKIP LOCKED
				LIMIT ${batchSize}
			)
			UPDATE file_scan_jobs AS job
			SET status = 'processing', attempts = job.attempts + 1, locked_at = NOW(), updated_at = NOW()
			FROM candidate
			WHERE job.id = candidate.id
			RETURNING job.id, job.file_object_id, job.attempts
		`)
		return (result as unknown as { rows: ClaimedJob[] }).rows ?? []
	}

	private async process(job: ClaimedJob): Promise<void> {
		const [file] = await db
			.select({
				id: fileObjects.id,
				bucket: fileObjects.bucket,
				s3Key: fileObjects.s3Key,
				ownerEmail: users.email,
			})
			.from(fileObjects)
			.innerJoin(users, eq(users.id, fileObjects.ownerUserId))
			.where(eq(fileObjects.id, job.file_object_id))
			.limit(1)

		if (!file) {
			await this.complete(job.id)
			return
		}

		try {
			await db
				.update(fileObjects)
				.set({ virusScanStatus: "pending" })
				.where(eq(fileObjects.id, file.id))
			const object = await this.storage.openReadStream(file.bucket as QlegalFileBucket, file.s3Key)
			const result = await this.clamav.scanStream(object.stream)
			if (result.infected) {
				await db
					.update(fileObjects)
					.set({ virusScanStatus: "infected" })
					.where(eq(fileObjects.id, file.id))
				await this.complete(job.id)
				await this.notifier.infected({
					email: file.ownerEmail,
					fileId: file.id,
					signature: result.signature,
				})
				return
			}

			await db
				.update(fileObjects)
				.set({ virusScanStatus: "clean" })
				.where(eq(fileObjects.id, file.id))
			await this.complete(job.id)
		} catch (error) {
			await this.fail(job, errorMessage(error))
		}
	}

	private async complete(jobId: number): Promise<void> {
		await db
			.update(fileScanJobs)
			.set({ status: "complete", completedAt: new Date(), updatedAt: new Date() })
			.where(eq(fileScanJobs.id, jobId))
	}

	private async fail(job: ClaimedJob, reason: string): Promise<void> {
		await db
			.update(fileObjects)
			.set({ virusScanStatus: "error" })
			.where(eq(fileObjects.id, job.file_object_id))

		if (job.attempts < MAX_ATTEMPTS) {
			await db
				.update(fileScanJobs)
				.set({
					status: "retry",
					availableAt: new Date(Date.now() + retryDelayMs(job.attempts)),
					lastError: reason,
					updatedAt: new Date(),
				})
				.where(eq(fileScanJobs.id, job.id))
			this.log.warn(
				JSON.stringify({
					event: "file_scan_retry",
					fileId: job.file_object_id,
					attempt: job.attempts,
					reason,
				})
			)
			return
		}

		await db
			.update(fileScanJobs)
			.set({ status: "failed", lastError: reason, completedAt: new Date(), updatedAt: new Date() })
			.where(and(eq(fileScanJobs.id, job.id), eq(fileScanJobs.status, "processing")))
		await this.notifier.exhausted({
			operatorEmail: this.operatorEmail,
			fileId: job.file_object_id,
			reason,
		})
	}
}
