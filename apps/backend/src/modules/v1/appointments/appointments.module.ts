import { Module, forwardRef } from "@nestjs/common"

import { env } from "@/config/env.config"
import { EMAIL_ADAPTER } from "@/services/email/email-adapter"
import { ConsoleEmailAdapter } from "@/services/email/console-email.adapter"
import { ResendEmailAdapter } from "@/services/email/resend-email.adapter"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { RegistryModule } from "../registry/registry.module"
import { SessionsModule } from "../sessions/sessions.module"

import { AppointmentsCanStartCron } from "./appointments-can-start.cron"
import { AppointmentsController } from "./appointments.controller"
import { AppointmentsService } from "./appointments.service"

@Module({
	imports: [EventsModule, FilesModule, RegistryModule, forwardRef(() => SessionsModule)],
	controllers: [AppointmentsController],
	providers: [
		AppointmentsService,
		AppointmentsCanStartCron,
		{
			provide: EMAIL_ADAPTER,
			useClass: env.RESEND_API_KEY ? ResendEmailAdapter : ConsoleEmailAdapter,
		},
	],
	exports: [AppointmentsService],
})
export class AppointmentsModule {}
