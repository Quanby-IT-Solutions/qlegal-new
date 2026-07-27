import { forwardRef, Module } from "@nestjs/common"

import { EventsModule } from "../events/events.module"
import { PaymentsModule } from "../payments/payments.module"
import { WalletController } from "./wallet.controller"
import { WalletService } from "./wallet.service"

@Module({
	imports: [EventsModule, forwardRef(() => PaymentsModule)],
	controllers: [WalletController],
	providers: [WalletService],
	exports: [WalletService],
})
export class WalletModule {}
