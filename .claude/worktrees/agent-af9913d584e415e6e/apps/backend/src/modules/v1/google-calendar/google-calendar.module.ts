import { Module } from "@nestjs/common"

import {
	GoogleCalendarController,
	GoogleCalendarOAuthController,
} from "./google-calendar.controller"
import { GoogleCalendarService } from "./google-calendar.service"

@Module({
	controllers: [GoogleCalendarController, GoogleCalendarOAuthController],
	providers: [GoogleCalendarService],
	exports: [GoogleCalendarService],
})
export class GoogleCalendarModule {}
