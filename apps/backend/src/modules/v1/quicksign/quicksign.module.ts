import { Module } from "@nestjs/common"

import { QuicksignController } from "./quicksign.controller"
import { QuicksignService } from "./quicksign.service"

@Module({
	controllers: [QuicksignController],
	providers: [QuicksignService],
})
export class QuicksignModule {}
