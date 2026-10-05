import { Module } from "@nestjs/common"

import { RateLimitModule } from "@/common/rate-limit/rate-limit.module"

import { EventsModule } from "../events/events.module"
import { VouchersController } from "./vouchers.controller"
import { VouchersService } from "./vouchers.service"

@Module({
	imports: [EventsModule, RateLimitModule],
	controllers: [VouchersController],
	providers: [VouchersService],
})
export class VouchersModule {}
