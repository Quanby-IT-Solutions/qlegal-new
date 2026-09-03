import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"
import { expireStaleVerifiedIdentities } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"

@Injectable()
export class ExpireIdentityCron {
	private readonly log = new Logger(ExpireIdentityCron.name)

	constructor(private readonly locks: DistributedLockService) {}

	@Cron(CronExpression.EVERY_HOUR)
	async expireStaleIdentities(): Promise<void> {
		await this.locks.withLock("cron:expire-stale-identity", 50 * 60_000, async () => {
			try {
				const result = await expireStaleVerifiedIdentities()
				if (result.expired > 0) {
					this.log.log(
						`Expired ${result.expired} of ${result.scanned} stale verified KYC profile(s).`
					)
				}
			} catch (error) {
				this.log.error("Stale KYC identity sweep failed", error as Error)
			}
		})
	}
}
