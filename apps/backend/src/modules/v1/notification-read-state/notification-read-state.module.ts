import { Module } from "@nestjs/common"

import { NotificationReadStateController } from "./notification-read-state.controller"
import { NotificationReadStateService } from "./notification-read-state.service"

@Module({
	controllers: [NotificationReadStateController],
	providers: [NotificationReadStateService],
})
export class NotificationReadStateModule {}
