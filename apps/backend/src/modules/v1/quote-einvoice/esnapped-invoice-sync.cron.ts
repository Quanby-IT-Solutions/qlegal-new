import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { QuoteEinvoiceSyncService } from "./quote-einvoice-sync.service"

/**
 * Backup to the Billeroo redeem webhook: every 2 minutes, retry unsent quote e-invoices and
 * poll e-Snapped status for sent ones. Guarded by a distributed lock (multi-instance safe).
 */
@Injectable()
export class EsnappedInvoiceSyncCron {
	private readonly log = new Logger(EsnappedInvoiceSyncCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly sync: QuoteEinvoiceSyncService
	) {}

	@Cron("0 */2 * * * *")
	async run(): Promise<void> {
		await this.locks.withLock("cron:esnapped-invoice-sync", 110_000, async () => {
			try {
				const result = await this.sync.syncOpenIntents()
				if (result.issued || result.confirmed || result.refunded) {
					this.log.log(
						`e-Snapped sync: issued=${result.issued} confirmed=${result.confirmed} refunded=${result.refunded}`
					)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.error(`e-Snapped invoice sync failed: ${msg}`)
			}
		})
	}
}
