import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { ClientBillingService } from "./client-billing.service"

@Injectable()
export class ClientBillingStatementCron {
	private readonly log = new Logger(ClientBillingStatementCron.name)

	constructor(
		private readonly billing: ClientBillingService,
		private readonly locks: DistributedLockService
	) {}

	/** 00:15 Asia/Manila on the 1st: issue last month's billing statements. */
	@Cron("15 0 1 * *", { timeZone: "Asia/Manila" })
	async issueMonthlyStatements(): Promise<void> {
		await this.locks.withLock("cron:client-billing-statement-issue", 30 * 60_000, async () => {
			try {
				const result = await this.billing.runStatementIssueCycle()
				this.log.log(JSON.stringify({ event: "client_billing_statement_issue", ...result }))
			} catch (error) {
				this.log.error("client_billing_statement_issue failed", error as Error)
			}
		})
	}

	/** Hourly catch-up. Issuing a period is idempotent per account. */
	@Cron(CronExpression.EVERY_HOUR)
	async catchUpStatements(): Promise<void> {
		await this.locks.withLock("cron:client-billing-statement-issue", 30 * 60_000, async () => {
			try {
				const result = await this.billing.runStatementIssueCycle()
				if (result.created > 0) {
					this.log.log(JSON.stringify({ event: "client_billing_statement_catchup", ...result }))
				}
			} catch (error) {
				this.log.error("client_billing_statement_catchup failed", error as Error)
			}
		})
	}
}
