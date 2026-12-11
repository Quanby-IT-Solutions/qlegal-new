import { Logger, type INestApplication } from "@nestjs/common"
import { SchedulerRegistry } from "@nestjs/schedule"

import { env } from "@/config/env.config"

/**
 * Jobs that drive the document and appointment lifecycle. They keep running under
 * `CRON_JOBS=core` (the development default) so local flows behave like production.
 */
export const CORE_CRON_JOBS = [
	"appointments-can-start",
	"appointments-session-limits",
	"appointments-end-ren-after-enp-left",
	"appointments-quote-expiry",
	"document-review-quote-send-expiry",
	"document-review-open-pool-retention",
] as const

const logger = new Logger("CronGate")

/**
 * `CRON_JOBS=all` (production default) leaves every job running. `core` stops all jobs except
 * {@link CORE_CRON_JOBS}: partner/RMS polling, calendar, KYC, payments, billing and registry
 * sync stay off locally. `off` stops them all. Call after the app has started its scheduler.
 */
export function applyCronGate(app: INestApplication): void {
	const mode = env.CRON_JOBS ?? (env.NODE_ENV === "production" ? "all" : "core")
	if (mode === "all") return
	const registry = app.get(SchedulerRegistry)
	const keep = new Set<string>(mode === "core" ? CORE_CRON_JOBS : [])
	let stopped = 0
	for (const [name, job] of registry.getCronJobs()) {
		if (keep.has(name)) continue
		void job.stop()
		stopped += 1
	}
	logger.log(
		`CRON_JOBS=${mode}: stopped ${stopped} scheduled job(s)${
			mode === "core" ? `; kept ${[...keep].join(", ")}` : ""
		}. Set CRON_JOBS=all to run everything.`
	)
}
