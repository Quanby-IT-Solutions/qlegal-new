import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { ResumableUploadsService } from "./resumable-uploads.service"

/**
 * BEN-5 — removes upload fragments nobody finished (FR-DOC-03, SEC-05).
 *
 * A part-sent document is still the user's data sitting on a disk, and an upload abandoned
 * on a train is not a request to keep it indefinitely. Hourly rather than per-minute: the
 * window is a day, so checking sixty times an hour would be sixty scans to find nothing.
 *
 * Locked like the other crons, so two instances do not both try to unlink the same file and
 * one of them log an error for work the other did correctly.
 */
@Injectable()
export class AbandonedUploadsCron {
	private readonly log = new Logger(AbandonedUploadsCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly uploads: ResumableUploadsService
	) {}

	@Cron(CronExpression.EVERY_HOUR)
	async purge(): Promise<void> {
		await this.locks.withLock("cron:abandoned-uploads", 55_000, async () => {
			try {
				const removed = await this.uploads.purgeAbandoned()
				// Logged only when something happened. An hourly "removed 0" is a line that
				// teaches operators to stop reading the log.
				if (removed > 0) this.log.log(`Removed ${removed} abandoned upload fragment(s)`)
			} catch (error) {
				this.log.error("Failed to purge abandoned uploads", error)
			}
		})
	}
}
