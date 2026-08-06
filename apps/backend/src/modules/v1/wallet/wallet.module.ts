import { forwardRef, Module } from "@nestjs/common"

import { EventsModule } from "../events/events.module"
import { PaymentsModule } from "../payments/payments.module"
import { TokensModule } from "../tokens/tokens.module"
import { WalletController } from "./wallet.controller"
import { WalletService } from "./wallet.service"

@Module({
	imports: [EventsModule, forwardRef(() => PaymentsModule), forwardRef(() => TokensModule)],
	controllers: [WalletController],
	providers: [WalletService],
	exports: [WalletService],
})
export class WalletModule {}
