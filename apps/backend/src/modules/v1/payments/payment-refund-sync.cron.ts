import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { PaymentRefundService } from "./payment-refund.service"

@Injectable()
export class PaymentRefundSyncCron {
	private readonly log = new Logger(PaymentRefundSyncCron.name)

	constructor(private readonly refunds: PaymentRefundService) {}

	@Cron(CronExpression.EVERY_HOUR)
	async syncPendingRefunds(): Promise<void> {
		try {
			const settled = await this.refunds.syncPendingRefundAttempts()
			if (settled > 0) {
				this.log.log(JSON.stringify({ event: "payment_refund_sync", settled }))
			}
		} catch (error) {
			this.log.error("payment_refund_sync failed", error as Error)
		}
	}
}
