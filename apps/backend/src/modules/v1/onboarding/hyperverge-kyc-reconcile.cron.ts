import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { HypervergeKycReconcileService } from "./hyperverge-kyc-reconcile.service"

const BOOT_RECONCILE_DELAY_MS = 10_000

@Injectable()
export class HypervergeKycReconcileCron implements OnModuleInit {
	private readonly log = new Logger(HypervergeKycReconcileCron.name)

	constructor(
		private readonly reconcile: HypervergeKycReconcileService,
		private readonly locks: DistributedLockService
	) {}

	onModuleInit(): void {
		const timer = setTimeout(() => {
			void this.syncStuckKyc()
		}, BOOT_RECONCILE_DELAY_MS)
		timer.unref?.()
	}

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
