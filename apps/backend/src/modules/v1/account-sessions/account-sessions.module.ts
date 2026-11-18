import { Module } from "@nestjs/common"

import { AccountSessionsController } from "./account-sessions.controller"
import { AccountSessionsService } from "./account-sessions.service"

/** T-008 §4A: own-session list and sign-out for the admin Security page. */
@Module({
	controllers: [AccountSessionsController],
	providers: [AccountSessionsService],
})
export class AccountSessionsModule {}
