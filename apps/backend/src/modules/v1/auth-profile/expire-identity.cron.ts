import { Inject, Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"
import { expireStaleVerifiedIdentities } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { notifyEnpsOfClientGovernmentId } from "@/modules/v1/auth-profile/lib/notify-enp-client-government-id"

@Injectable()
export class ExpireIdentityCron {
	private readonly log = new Logger(ExpireIdentityCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	@Cron(CronExpression.EVERY_HOUR)
	async expireStaleIdentities(): Promise<void> {
		await this.locks.withLock("cron:expire-stale-identity", 50 * 60_000, async () => {
			try {
				const result = await expireStaleVerifiedIdentities()
				if (result.expired > 0) {
					this.log.log(
						`Expired ${result.expired} of ${result.scanned} verified KYC profile(s) with an expired government ID.`
					)
				}
			} catch (error) {
				this.log.error("Government ID expiry sweep failed", error as Error)
			}
			try {
				const sent = await notifyEnpsOfClientGovernmentId(this.email)
				if (sent > 0) {
					this.log.log(`Sent ${sent} client government-ID notice(s) to ENPs.`)
				}
			} catch (error) {
				this.log.error("Client government ID ENP notice sweep failed", error as Error)
			}
		})
	}
}
