import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { RegistryService } from "./registry.service"

@Injectable()
export class RegistryScAutoSyncCron {
	private readonly log = new Logger(RegistryScAutoSyncCron.name)

	constructor(
		private readonly registry: RegistryService,
		private readonly locks: DistributedLockService
	) {}

	@Cron("0 */2 * * * *")
	async syncPendingNotarialActs(): Promise<void> {
		await this.locks.withLock("cron:registry-sc-auto-sync", 10 * 60_000, async () => {
			try {
				await this.registry.autoSyncPendingScActs()
			} catch (error) {
				this.log.error("registry_sc_auto_sync failed", error as Error)
			}
		})
	}
}
