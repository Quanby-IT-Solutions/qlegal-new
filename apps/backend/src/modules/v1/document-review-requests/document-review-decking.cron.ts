import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

/**
 * Advances the open-pool deck: when an ENP's exclusive offer window lapses
 * without an approve or a pass, the next ENP in rotation gets their turn.
 * Every 30 seconds so a lapsed window costs the waiting client at most half a
 * minute on top of the window itself.
 */
@Injectable()
export class DocumentReviewDeckingCron {
	private readonly log = new Logger(DocumentReviewDeckingCron.name)

	constructor(
		private readonly reviews: DocumentReviewRequestsService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_30_SECONDS)
	async sweep(): Promise<void> {
		await this.locks.withLock("cron:document-review-decking", 25_000, async () => {
			try {
				const advanced = await this.reviews.sweepExpiredDeckOffers()
				if (advanced > 0) this.log.log(`Advanced ${advanced} lapsed deck offer(s)`)
			} catch (error) {
				this.log.error("deck sweep failed", error as Error)
			}
		})
	}
}
