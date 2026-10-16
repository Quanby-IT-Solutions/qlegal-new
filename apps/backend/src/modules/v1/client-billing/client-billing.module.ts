import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { ClientBillingOverdueCron } from "./client-billing-overdue.cron"
import { ClientBillingStatementCron } from "./client-billing-statement.cron"
import { ClientBillingController } from "./client-billing.controller"
import { ClientBillingService } from "./client-billing.service"

@Module({
	imports: [EventsModule, FilesModule],
	controllers: [ClientBillingController],
	providers: [
		ClientBillingService,
		ClientBillingStatementCron,
		ClientBillingOverdueCron,
		emailAdapterProvider,
	],
	exports: [ClientBillingService],
})
export class ClientBillingModule {}
