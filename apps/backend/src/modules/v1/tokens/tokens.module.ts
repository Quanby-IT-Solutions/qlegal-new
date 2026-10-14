import { Module } from "@nestjs/common"

import { BillerooModule } from "@/services/billeroo/billeroo.module"
import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { WalletModule } from "../wallet/wallet.module"
import { ExternalTokenPurchaseService } from "./external-token-purchase.service"
import { TokensController } from "./tokens.controller"
import { TokensService } from "./tokens.service"

@Module({
	imports: [EventsModule, TlpeModule, BillerooModule, WalletModule, FilesModule],
	controllers: [TokensController],
	providers: [TokensService, ExternalTokenPurchaseService],
	exports: [TokensService],
})
export class TokensModule {}
