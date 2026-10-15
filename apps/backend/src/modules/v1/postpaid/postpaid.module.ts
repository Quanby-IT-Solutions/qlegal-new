import { Module } from "@nestjs/common"

import { BillerooModule } from "@/services/billeroo/billeroo.module"
import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { TokensModule } from "../tokens/tokens.module"
import { PostpaidOverdueCron } from "./postpaid-overdue.cron"
import { PostpaidController } from "./postpaid.controller"
import { PostpaidStatementCron } from "./postpaid-statement.cron"
import { PostpaidService } from "./postpaid.service"

@Module({
	imports: [TokensModule, BillerooModule, EventsModule],
	controllers: [PostpaidController],
	providers: [PostpaidService, PostpaidStatementCron, PostpaidOverdueCron, emailAdapterProvider],
	exports: [PostpaidService],
})
export class PostpaidModule {}
