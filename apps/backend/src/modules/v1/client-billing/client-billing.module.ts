import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { ClientBillingStatementCron } from "./client-billing-statement.cron"
import { ClientBillingController } from "./client-billing.controller"
import { ClientBillingService } from "./client-billing.service"

@Module({
	imports: [EventsModule],
	controllers: [ClientBillingController],
	providers: [ClientBillingService, ClientBillingStatementCron, emailAdapterProvider],
	exports: [ClientBillingService],
})
export class ClientBillingModule {}
