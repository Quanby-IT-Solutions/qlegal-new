import { Module } from "@nestjs/common"

import { TlpeModule } from "@/services/tlpe/tlpe.module"
import { RegistryModule } from "@/modules/v1/registry/registry.module"
import { EventsModule } from "@/modules/v1/events/events.module"

import { EnbAccessController } from "./enb-access.controller"
import { EnbAccessPaymentService } from "./enb-access-payment.service"
import { EnbAccessService } from "./enb-access.service"

@Module({
	imports: [RegistryModule, TlpeModule, EventsModule],
	controllers: [EnbAccessController],
	providers: [EnbAccessService, EnbAccessPaymentService],
})
export class EnbAccessModule {}
