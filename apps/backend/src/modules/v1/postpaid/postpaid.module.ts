import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { TokensModule } from "../tokens/tokens.module"
import { PostpaidOverdueCron } from "./postpaid-overdue.cron"
import { PostpaidStatementCron } from "./postpaid-statement.cron"
import { PostpaidController } from "./postpaid.controller"
import { PostpaidService } from "./postpaid.service"

@Module({
	imports: [TokensModule, EventsModule],
	controllers: [PostpaidController],
	providers: [PostpaidService, PostpaidStatementCron, PostpaidOverdueCron, emailAdapterProvider],
	exports: [PostpaidService],
})
export class PostpaidModule {}
