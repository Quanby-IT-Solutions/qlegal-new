import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PostpaidService } from "./postpaid.service"

@Injectable()
export class PostpaidOverdueCron {
	private readonly log = new Logger(PostpaidOverdueCron.name)

	constructor(
		private readonly postpaid: PostpaidService,
		private readonly locks: DistributedLockService
	) {}

	/** 09:00 Asia/Manila daily: due-soon reminders, then overdue + suspension. */
	@Cron("0 9 * * *", { timeZone: "Asia/Manila" })
	async markOverdue(): Promise<void> {
		await this.locks.withLock("cron:postpaid-overdue", 30 * 60_000, async () => {
			try {
				const result = await this.postpaid.runOverdueCycle()
				if (result.reminded > 0 || result.overdue > 0) {
					this.log.log(JSON.stringify({ event: "postpaid_overdue", ...result }))
				}
			} catch (error) {
				this.log.error("postpaid_overdue failed", error as Error)
			}
		})
	}

	/** Redeem vouchers for paid statements once AltPayNet approves them. */
	@Cron(CronExpression.EVERY_10_MINUTES)
	async settlePaid(): Promise<void> {
		await this.locks.withLock("cron:postpaid-settlement", 9 * 60_000, async () => {
			try {
				const settled = await this.postpaid.runSettlementCycle()
				if (settled > 0) {
					this.log.log(JSON.stringify({ event: "postpaid_settlement", settled }))
				}
			} catch (error) {
				this.log.error("postpaid_settlement failed", error as Error)
			}
		})
	}
}
