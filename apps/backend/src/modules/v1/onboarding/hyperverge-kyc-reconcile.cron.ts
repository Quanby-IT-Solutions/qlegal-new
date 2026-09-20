import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { HypervergeKycReconcileService } from "./hyperverge-kyc-reconcile.service"

@Injectable()
export class HypervergeKycReconcileCron {
	private readonly log = new Logger(HypervergeKycReconcileCron.name)

	constructor(
		private readonly reconcile: HypervergeKycReconcileService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_5_MINUTES)
	async syncStuckKyc(): Promise<void> {
		await this.locks.withLock("cron:hyperverge-kyc-reconcile", 4 * 60_000, async () => {
			try {
				await this.reconcile.reconcileStuckTransactions()
			} catch (error) {
				this.log.error("hyperverge_kyc_reconcile failed", error as Error)
			}
		})
	}
}
