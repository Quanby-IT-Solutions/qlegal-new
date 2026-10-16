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

	/** 00:15 Asia/Manila on the 1st: issue last month's statements of account. */
	@Cron("15 0 1 * *", { timeZone: "Asia/Manila" })
	async issueMonthlyStatements(): Promise<void> {
		await this.run("client_billing_statement_issue", true)
	}

	/** Hourly catch-up for a missed 1st-of-month run (issuing is idempotent per account and period). */
	@Cron(CronExpression.EVERY_HOUR)
	async catchUpStatements(): Promise<void> {
		await this.run("client_billing_statement_catch_up", false)
	}

	private async run(event: string, alwaysLog: boolean): Promise<void> {
		await this.locks.withLock("cron:client-billing-statement-issue", 30 * 60_000, async () => {
			try {
				const result = await this.billing.runStatementIssueCycle()
				if (alwaysLog || result.created > 0) {
					this.log.log(JSON.stringify({ event, ...result }))
				}
			} catch (error) {
				this.log.error(`${event} failed`, error as Error)
			}
		})
	}
}
