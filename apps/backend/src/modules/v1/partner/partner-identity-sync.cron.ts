import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PartnerService } from "./partner.service"

@Injectable()
export class PartnerIdentitySyncCron {
	private readonly log = new Logger(PartnerIdentitySyncCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly partners: PartnerService
	) {}

	@Cron("0 */2 * * * *")
	async pushIdentityChanges(): Promise<void> {
		await this.locks.withLock("cron:partner-identity-sync", 110_000, async () => {
			try {
				const pushed = await this.partners.syncIdentityChanges()
				if (pushed > 0) this.log.log(`Queued ${pushed} user.identity-updated webhook(s)`)
			} catch (error) {
				this.log.error("Partner identity sync failed", error as Error)
			}
		})
	}
}
