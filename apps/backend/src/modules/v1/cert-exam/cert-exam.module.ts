import { Module } from "@nestjs/common"

import { ConsoleEmailAdapter } from "@/services/email/console-email.adapter"
import { EMAIL_ADAPTER } from "@/services/email/email-adapter"
import { ResendEmailAdapter } from "@/services/email/resend-email.adapter"
import { env } from "@/config/env.config"

import { CertExamExpiryCron } from "./cert-exam-expiry.cron"
import { CertExamController } from "./cert-exam.controller"
import { CertExamService } from "./cert-exam.service"

@Module({
	controllers: [CertExamController],
	providers: [
		CertExamService,
		CertExamExpiryCron,
		{
			provide: EMAIL_ADAPTER,
			useClass: env.RESEND_API_KEY ? ResendEmailAdapter : ConsoleEmailAdapter,
		},
	],
})
export class CertExamModule {}
