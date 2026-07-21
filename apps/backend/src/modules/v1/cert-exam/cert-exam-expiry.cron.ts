import { Injectable, Logger } from "@nestjs/common"
import { Cron, CronExpression } from "@nestjs/schedule"

import { DistributedLockService } from "@/common/distributed-lock/distributed-lock.service"

import { CertExamService } from "./cert-exam.service"

@Injectable()
export class CertExamExpiryCron {
	private readonly log = new Logger(CertExamExpiryCron.name)

	constructor(
		private readonly certExam: CertExamService,
		private readonly locks: DistributedLockService
	) {}

	@Cron(CronExpression.EVERY_MINUTE)
	async sweep(): Promise<void> {
		await this.locks.withLock("cron:cert-exam-expiry", 55_000, async () => {
			try {
				await this.certExam.sweepExpiredExamAttempts()
			} catch (error) {
				this.log.error("cert exam expiry sweep failed", error as Error)
			}
		})
	}
}
