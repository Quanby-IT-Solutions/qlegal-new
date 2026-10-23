import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { DocumentReviewRequestsService } from "../document-review-requests/document-review-requests.service"
import { AppointmentsService } from "./appointments.service"

@Injectable()
export class QuoteExpiryCron {
	private readonly log = new Logger(QuoteExpiryCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly appointmentsService: AppointmentsService,
		private readonly documentReviewRequests: DocumentReviewRequestsService
	) {}

	@Cron(CronExpression.EVERY_MINUTE)
	async expireUnpaidQuotes(): Promise<void> {
		await this.locks.withLock("cron:quote-expiry", 55_000, async () => {
			try {
				const [directExpired, reviewExpired] = await Promise.all([
					this.appointmentsService.expireQuotedDirectBookings(),
					this.documentReviewRequests.expireQuotedRequests(),
				])
				if (directExpired > 0 || reviewExpired > 0) {
					this.log.log(
						`Expired ${directExpired} direct-booking quote(s) and ${reviewExpired} document-review quote(s)`
					)
				}
			} catch (error) {
				this.log.error("Quote expiry cron failed", error as Error)
			}
		})
	}
}
