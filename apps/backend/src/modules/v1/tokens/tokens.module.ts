import { forwardRef, Module } from "@nestjs/common"

import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { EventsModule } from "../events/events.module"
import { WalletModule } from "../wallet/wallet.module"
import { TokensController } from "./tokens.controller"
import { TokensService } from "./tokens.service"

@Module({
	imports: [EventsModule, TlpeModule, forwardRef(() => WalletModule)],
	controllers: [TokensController],
	providers: [TokensService],
	exports: [TokensService],
})
export class TokensModule {}
