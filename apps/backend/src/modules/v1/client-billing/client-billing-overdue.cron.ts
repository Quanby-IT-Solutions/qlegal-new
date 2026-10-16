import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { ClientBillingService } from "./client-billing.service"

@Injectable()
export class ClientBillingOverdueCron {
	private readonly log = new Logger(ClientBillingOverdueCron.name)

	constructor(
		private readonly billing: ClientBillingService,
		private readonly locks: DistributedLockService
	) {}

	/** 09:00 Asia/Manila daily: due-soon reminders and overdue marking. */
	@Cron("0 9 * * *", { timeZone: "Asia/Manila" })
	async runDaily(): Promise<void> {
		await this.locks.withLock("cron:client-billing-overdue", 30 * 60_000, async () => {
			try {
				const result = await this.billing.runOverdueCycle()
				this.log.log(JSON.stringify({ event: "client_billing_overdue", ...result }))
			} catch (error) {
				this.log.error("client_billing_overdue failed", error as Error)
			}
		})
	}
}
