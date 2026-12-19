import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common"
import { eq, sql } from "drizzle-orm"

import { batchSealingJobs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { QsignSigningService } from "../qsign-signing/qsign-signing.service"

export interface ClaimedBatchSealJob {
	id: string
	batch_run_id: string
	appointment_id: string
	document_file_object_id: string
	enp_user_id: string
	enp_session_id: string | null
	assent_version_id: string
	attempts: number
	max_attempts: number
}

const POLL_INTERVAL_MS = 2_000
const DEFAULT_CONCURRENCY = 4

/**
 * Durable Postgres SKIP LOCKED worker for sealing up to 100 notarization documents per batch
 * without blocking HTTP requests or exhausting memory. Runs inside the NestJS API process.
 */
@Injectable()
export class BatchSealingWorker implements OnModuleInit, OnModuleDestroy {
	private readonly log = new Logger(BatchSealingWorker.name)
	private timer: ReturnType<typeof setInterval> | null = null
	private draining = false
	private stopping = false
	private readonly concurrency = DEFAULT_CONCURRENCY

	constructor(private readonly qsignSigning: QsignSigningService) {}

	onModuleInit(): void {
		if (process.env.NODE_ENV === "test") return
		this.timer = setInterval(() => {
			void this.tick()
		}, POLL_INTERVAL_MS)
		this.timer.unref?.()
		this.log.log(`Batch sealing worker initialized (concurrency=${this.concurrency})`)
	}

	onModuleDestroy(): void {
		this.stopping = true
		if (this.timer) {
			clearInterval(this.timer)
			this.timer = null
		}
	}

	/** Immediately triggers a drain cycle when a new batch is enqueued or retried. */
	wake(): void {
		if (this.stopping || process.env.NODE_ENV === "test") return
		void this.tick()
	}

	async tick(): Promise<number> {
		if (this.draining || this.stopping) return 0
		this.draining = true
		let processed = 0
		try {
			while (!this.stopping) {
				const jobs = await this.claimBatch(this.concurrency)
				if (jobs.length === 0) break
				await Promise.allSettled(jobs.map(job => this.processJob(job)))
				processed += jobs.length
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			// Tolerate startup before migration has run on an environment
			if (!msg.includes("batch_sealing_jobs")) {
				this.log.warn(`Batch sealing tick error: ${msg}`)
			}
		} finally {
			this.draining = false
		}
		return processed
	}

	async claimBatch(limit = this.concurrency): Promise<ClaimedBatchSealJob[]> {
		const batchSize = Math.max(1, Math.min(8, Math.floor(limit)))
		const result = await db.execute(sql`
			WITH candidate AS (
				SELECT id
				FROM batch_sealing_jobs
				WHERE (status IN ('queued', 'retry') AND available_at <= NOW())
					OR (status = 'processing' AND locked_at < NOW() - INTERVAL '5 minutes')
				ORDER BY available_at ASC, created_at ASC
				FOR UPDATE SKIP LOCKED
				LIMIT ${batchSize}
			)
			UPDATE batch_sealing_jobs AS job
			SET status = 'processing',
			    attempts = job.attempts + 1,
			    locked_at = NOW(),
			    updated_at = NOW()
			FROM candidate
			WHERE job.id = candidate.id
			RETURNING
				job.id,
				job.batch_run_id,
				job.appointment_id,
				job.document_file_object_id,
				job.enp_user_id,
				job.enp_session_id,
				job.assent_version_id,
				job.attempts,
				job.max_attempts
		`)
		return (result as unknown as { rows: ClaimedBatchSealJob[] }).rows ?? []
	}

	async processJob(job: ClaimedBatchSealJob): Promise<void> {
		try {
			await this.qsignSigning.completeSigning(
				job.enp_user_id,
				job.enp_session_id,
				{
					scope: {
						kind: "meeting",
						appointmentId: job.appointment_id,
						documentFileObjectId: job.document_file_object_id,
					},
					assentVersionId: job.assent_version_id,
				}
			)
			await db
				.update(batchSealingJobs)
				.set({
					status: "completed",
					completedAt: new Date(),
					lockedAt: null,
					lastError: null,
					updatedAt: new Date(),
				})
				.where(eq(batchSealingJobs.id, job.id))
		} catch (err) {
			const detail = err instanceof Error ? err.message : String(err)
			const shouldRetry = job.attempts < job.max_attempts
			const backoffSec = Math.min(60, 5 * Math.pow(2, Math.max(0, job.attempts - 1)))
			await db
				.update(batchSealingJobs)
				.set({
					status: shouldRetry ? "retry" : "failed",
					availableAt: shouldRetry ? new Date(Date.now() + backoffSec * 1000) : new Date(),
					lockedAt: null,
					lastError: detail.slice(0, 1000),
					updatedAt: new Date(),
				})
				.where(eq(batchSealingJobs.id, job.id))
			this.log.warn(
				`Batch seal job ${job.id} (doc ${job.document_file_object_id}) ${shouldRetry ? `retrying in ${backoffSec}s` : "failed"}: ${detail}`
			)
		}
	}
}
