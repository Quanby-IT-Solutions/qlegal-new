import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"
import { env } from "@/config/env.config"

import { processDueHyperbotForwards, runHyperbotForwardMonitor } from "./hyperbot-forward-outbox"
import { runHyperbotForwardSweep } from "./hyperbot-forward-sweep"

/** Sends due Hyper Bot outbox rows, re-queues missed decisions and raises relay alerts. */
@Injectable()
export class HyperbotForwardCron {
	private readonly log = new Logger(HyperbotForwardCron.name)

	constructor(private readonly locks: DistributedLockService) {}

	@Cron(CronExpression.EVERY_30_SECONDS, { name: "hyperbot-forward-worker" })
	async drain(): Promise<void> {
		await this.locks.withLock("cron:hyperbot-forward-worker", 25_000, async () => {
			try {
				await processDueHyperbotForwards()
			} catch (error) {
				this.log.error("hyperbot_forward_worker failed", error as Error)
			}
		})
	}

	@Cron(CronExpression.EVERY_5_MINUTES, { name: "hyperbot-forward-sweep" })
	async sweepAndMonitor(): Promise<void> {
		await this.locks.withLock("cron:hyperbot-forward-sweep", 4 * 60_000, async () => {
			try {
				await runHyperbotForwardSweep({ lookbackHours: env.HYPERBOT_FORWARD_SWEEP_LOOKBACK_HOURS })
				await runHyperbotForwardMonitor({ staleHours: env.HYPERBOT_FORWARD_STALE_HOURS })
			} catch (error) {
				this.log.error("hyperbot_forward_sweep failed", error as Error)
			}
		})
	}
}
