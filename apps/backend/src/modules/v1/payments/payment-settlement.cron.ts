import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"
import { and, eq, lte } from "drizzle-orm"

import { paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

@Injectable()
export class PaymentSettlementCron {
	private readonly log = new Logger(PaymentSettlementCron.name)

	@Cron(CronExpression.EVERY_HOUR)
	async releaseDueSettlements(): Promise<void> {
		try {
			const now = new Date()
			const due = await db
				.update(paymentIntents)
				.set({
					settlementStatus: "settled",
					settledAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(paymentIntents.status, "succeeded"),
						eq(paymentIntents.settlementStatus, "pending"),
						lte(paymentIntents.settlementDueAt, now)
					)
				)
				.returning({ id: paymentIntents.id })

			if (due.length > 0) {
				this.log.log(
					JSON.stringify({ event: "payment_settlement_release", settledCount: due.length })
				)
			}
		} catch (error) {
			this.log.error("payment_settlement_release failed", error as Error)
		}
	}
}
