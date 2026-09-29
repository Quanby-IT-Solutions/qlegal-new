import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { PartnerDocumentsService } from "./partner-documents.service"

@Injectable()
export class PartnerDocumentsCron {
	private readonly log = new Logger(PartnerDocumentsCron.name)

	constructor(
		private readonly locks: DistributedLockService,
		private readonly documents: PartnerDocumentsService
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
}
