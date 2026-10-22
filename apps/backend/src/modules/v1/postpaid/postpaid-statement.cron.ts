import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PostpaidService } from "./postpaid.service"

@Injectable()
export class PostpaidStatementCron {
	private readonly log = new Logger(PostpaidStatementCron.name)

	constructor(
		private readonly postpaid: PostpaidService,
		private readonly locks: DistributedLockService
	) {}

	/** 00:05 Asia/Manila on the 1st: bill last month's usage. */
	@Cron("5 0 1 * *", { timeZone: "Asia/Manila" })
	async issueMonthlyStatements(): Promise<void> {
		await this.locks.withLock("cron:postpaid-statement-issue", 30 * 60_000, async () => {
			try {
				const result = await this.postpaid.runStatementIssueCycle()
				this.log.log(JSON.stringify({ event: "postpaid_statement_issue", ...result }))
			} catch (error) {
				this.log.error("postpaid_statement_issue failed", error as Error)
			}
		})
	}

	/**
	 * Hourly retry for statements whose Billeroo invoice failed, plus a catch-up for a missed
	 * 1st-of-month run (statement creation is idempotent per wallet and period).
	 */
	@Cron(CronExpression.EVERY_HOUR)
	async retryPendingStatements(): Promise<void> {
		await this.locks.withLock("cron:postpaid-statement-issue", 30 * 60_000, async () => {
			try {
				const result = await this.postpaid.runStatementIssueCycle()
				if (result.created > 0 || result.issued > 0) {
					this.log.log(JSON.stringify({ event: "postpaid_statement_retry", ...result }))
				}
			} catch (error) {
				this.log.error("postpaid_statement_retry failed", error as Error)
			}
		})
	}
}
