import { Module } from "@nestjs/common"

import { EventsModule } from "../events/events.module"
import { SecretaryController } from "./secretary.controller"
import { SecretaryService } from "./secretary.service"

@Module({
	imports: [EventsModule],
	controllers: [SecretaryController],
	providers: [SecretaryService],
})
export class SecretaryModule {}
