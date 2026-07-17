import { Module } from "@nestjs/common"

import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { EventsModule } from "@/modules/v1/events/events.module"

import { EnbAccessPaymentService } from "./enb-access-payment.service"

@Module({
	imports: [TlpeModule, EventsModule],
	providers: [EnbAccessPaymentService],
	exports: [EnbAccessPaymentService],
})
export class EnbAccessPaymentModule {}
