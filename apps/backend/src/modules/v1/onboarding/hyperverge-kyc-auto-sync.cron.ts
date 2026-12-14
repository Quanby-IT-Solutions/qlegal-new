import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"

import { HypervergeKycAutoSyncService } from "./hyperverge-kyc-auto-sync.service"

/**
 * Every 2 minutes. The row claim is the lock: blue/green can run two backends, and production
 * has no Redis, so DistributedLockService would only lock inside one process.
 */
@Injectable()
export class HypervergeKycAutoSyncCron {
	private readonly log = new Logger(HypervergeKycAutoSyncCron.name)

	constructor(private readonly autoSync: HypervergeKycAutoSyncService) {}

	@Cron("*/2 * * * *")
	async syncPendingDecisions(): Promise<void> {
		try {
			await this.autoSync.run()
		} catch (error) {
			this.log.error("hyperverge_kyc_auto_sync failed", error as Error)
		}
	}
}
