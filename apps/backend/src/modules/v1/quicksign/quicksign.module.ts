import { Module } from "@nestjs/common"

import { env } from "@/config/env.config"
import { EMAIL_ADAPTER } from "@/services/email/email-adapter"
import { ConsoleEmailAdapter } from "@/services/email/console-email.adapter"
import { ResendEmailAdapter } from "@/services/email/resend-email.adapter"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"

import { QuicksignController } from "./quicksign.controller"
import { QuicksignService } from "./quicksign.service"

@Module({
	imports: [FilesModule, EventsModule],
	controllers: [QuicksignController],
	providers: [
		QuicksignService,
		{
			provide: EMAIL_ADAPTER,
			useClass: env.RESEND_API_KEY ? ResendEmailAdapter : ConsoleEmailAdapter,
		},
	],
})
export class QuicksignModule {}
