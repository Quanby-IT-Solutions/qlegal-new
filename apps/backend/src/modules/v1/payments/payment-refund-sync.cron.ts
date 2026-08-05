import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PaymentRefundService } from "./payment-refund.service"

@Injectable()
export class PaymentRefundSyncCron {
	private readonly log = new Logger(PaymentRefundSyncCron.name)

	constructor(
		private readonly refunds: PaymentRefundService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_HOUR)
	async syncPendingRefunds(): Promise<void> {
		await this.locks.withLock("cron:payment-refund-sync", 55 * 60_000, async () => {
			try {
				const settled = await this.refunds.syncPendingRefundAttempts()
				const reconciled = await this.refunds.reconcileExternalTlpeRefunds()
				if (settled > 0 || reconciled > 0) {
					this.log.log(JSON.stringify({ event: "payment_refund_sync", settled, reconciled }))
				}
			} catch (error) {
				this.log.error("payment_refund_sync failed", error as Error)
			}
		})
	}
}
