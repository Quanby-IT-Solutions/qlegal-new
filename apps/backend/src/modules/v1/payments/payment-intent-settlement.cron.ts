import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PaymentsService } from "./payments.service"

@Injectable()
export class PaymentIntentSettlementCron {
	private readonly log = new Logger(PaymentIntentSettlementCron.name)

	constructor(
		private readonly payments: PaymentsService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_HOUR)
	async settleDueIntents(): Promise<void> {
		await this.locks.withLock("cron:payment-intent-settlement", 55 * 60_000, async () => {
			try {
				const { backfilled, settled } = await this.payments.runSettlementCycle()
				if (backfilled > 0 || settled > 0) {
					this.log.log(
						JSON.stringify({
							event: "payment_intent_settlement",
							backfilled,
							settled,
						})
					)
				}
			} catch (error) {
				this.log.error("payment_intent_settlement failed", error as Error)
			}
		})
	}
}
