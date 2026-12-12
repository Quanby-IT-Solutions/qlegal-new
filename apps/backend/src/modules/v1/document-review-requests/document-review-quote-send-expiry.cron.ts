import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

/**
 * Closes pending uploads when the ENP misses the 30-minute quote-send window. RON-151: also
 * resumes stalled CTC paid -> certify handoffs and releases sealed CTCs the seal hook missed.
 */
@Injectable()
export class DocumentReviewQuoteSendExpiryCron {
	private readonly log = new Logger(DocumentReviewQuoteSendExpiryCron.name)

	constructor(
		private readonly reviews: DocumentReviewRequestsService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_MINUTE, { name: "document-review-quote-send-expiry" })
	async sweep(): Promise<void> {
		await this.locks.withLock("cron:document-review-quote-send-expiry", 55_000, async () => {
			try {
				const missed = await this.reviews.expireMissedQuoteSends()
				if (missed > 0) this.log.log(`Expired ${missed} missed quote-send window(s)`)
				const unpaid = await this.reviews.expireQuotedRequests()
				if (unpaid > 0) this.log.log(`Expired ${unpaid} unpaid document-review quote(s)`)
				const ctcClosed = await this.reviews.closeStrandedCtcStages()
				if (ctcClosed > 0) this.log.log(`Closed ${ctcClosed} stranded CTC stage(s)`)
				const resumed = await this.reviews.retryStrandedCtcHandoffs()
				if (resumed > 0) this.log.log(`Resumed ${resumed} stalled CTC handoff(s)`)
				const released = await this.reviews.releaseSealedCtcs()
				if (released > 0) this.log.log(`Released ${released} sealed CTC(s)`)
			} catch (error) {
				this.log.error("document-review quote-send expiry sweep failed", error as Error)
			}
		})
	}
}
