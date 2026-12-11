import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { AppointmentsService } from "./appointments.service"

/** Cancels unpaid quote shells so expired clients cannot later pay a stale quote. */
@Injectable()
export class QuoteExpiryCron {
	private readonly log = new Logger(QuoteExpiryCron.name)

	constructor(
		private readonly appointments: AppointmentsService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_MINUTE, { name: "appointments-quote-expiry" })
	async sweep(): Promise<void> {
		await this.locks.withLock("cron:quote-expiry", 55_000, async () => {
			try {
				const expired = await this.appointments.expireUnpaidQuotes()
				if (expired > 0) this.log.log(`Expired ${expired} unpaid quote(s)`)
			} catch (error) {
				this.log.error("quote expiry sweep failed", error as Error)
			}
		})
	}
}
