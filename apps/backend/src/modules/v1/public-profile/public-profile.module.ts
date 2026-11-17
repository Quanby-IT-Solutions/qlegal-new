import { Module } from "@nestjs/common"

import { EventsModule } from "../events/events.module"
import { PublicProfileController } from "./public-profile.controller"
import { PublicProfileService } from "./public-profile.service"

@Module({
	imports: [EventsModule],
	controllers: [PublicProfileController],
	providers: [PublicProfileService],
})
export class PublicProfileModule {}
