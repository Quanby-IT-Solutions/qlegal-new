import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PartnerWebhooksService } from "./partner-webhooks.service"

@Injectable()
export class PartnerWebhooksCron {
	private readonly log = new Logger(PartnerWebhooksCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly webhooks: PartnerWebhooksService
	) {}

	@Cron(CronExpression.EVERY_MINUTE)
	async retryDueDeliveries(): Promise<void> {
		await this.locks.withLock("cron:partner-webhook-retry", 55_000, async () => {
			try {
				await this.webhooks.processDue()
			} catch (error) {
				this.log.error("Partner webhook retry sweep failed", error as Error)
			}
		})
	}
}
