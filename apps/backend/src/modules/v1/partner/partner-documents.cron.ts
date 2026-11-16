import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PartnerDocumentsService } from "./partner-documents.service"
import { RmsDocumentReturnsService } from "./rms-document-returns.service"
import { RmsDocumentStatusService } from "./rms-document-status.service"

@Injectable()
export class PartnerDocumentsCron {
	private readonly log = new Logger(PartnerDocumentsCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly documents: PartnerDocumentsService,
		private readonly rmsStatus: RmsDocumentStatusService,
		private readonly rmsReturns: RmsDocumentReturnsService
	) {}

	@Cron(CronExpression.EVERY_MINUTE)
	async returnNotarizedDocuments(): Promise<void> {
		await this.locks.withLock("cron:partner-document-returns", 55_000, async () => {
			try {
				const { notarized, returned } = await this.documents.processReturns()
				if (notarized > 0 || returned > 0) {
					this.log.log(`Partner documents: ${notarized} notarized, ${returned} return attempt(s)`)
				}
			} catch (error) {
				this.log.error("Partner document returns failed", error as Error)
			}
		})
	}
	@Cron(CronExpression.EVERY_MINUTE)
	async returnRmsDocuments() {
		try {
			await this.rmsReturns.process()
		} catch {
			this.log.warn("RMS PDF returns will resume on the next scheduled run")
		}
	}

	@Cron(CronExpression.EVERY_MINUTE)
	async synchronizeRmsDocuments() {
		await this.locks.withLock("cron:rms-document-status", 55_000, async () => {
			try {
				await this.rmsStatus.process()
			} catch {
				this.log.warn("RMS status synchronization will retry on the next scheduled run")
			}
		})
	}
}
