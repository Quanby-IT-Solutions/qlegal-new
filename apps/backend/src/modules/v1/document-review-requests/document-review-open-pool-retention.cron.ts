import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

/**
 * Open-pool Available Documents retention:
 * - Mid-window completeness reminder email
 * - Cancel unclaimed uploads after 24 hours and email the client to re-upload
 */
@Injectable()
export class DocumentReviewOpenPoolRetentionCron {
	private readonly log = new Logger(DocumentReviewOpenPoolRetentionCron.name)

	constructor(
		private readonly reviews: DocumentReviewRequestsService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_MINUTE, { name: "document-review-open-pool-retention" })
	async sweep(): Promise<void> {
		await this.locks.withLock("cron:document-review-open-pool-retention", 55_000, async () => {
			try {
				const reminded = await this.reviews.sendOpenPoolCompletenessReminders()
				if (reminded > 0) {
					this.log.log(`Sent ${reminded} open-pool completeness reminder(s)`)
				}
				const expired = await this.reviews.expireStaleOpenPoolUploads()
				if (expired > 0) {
					this.log.log(`Expired ${expired} stale open-pool upload(s)`)
				}
			} catch (error) {
				this.log.error("document-review open-pool retention sweep failed", error as Error)
			}
		})
	}
}
