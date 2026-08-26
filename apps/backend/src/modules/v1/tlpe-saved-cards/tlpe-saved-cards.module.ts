import { Module } from "@nestjs/common"

import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { TlpeSavedCardsController } from "./tlpe-saved-cards.controller"
import { TlpeSavedCardsService } from "./tlpe-saved-cards.service"

@Module({
	imports: [TlpeModule],
	controllers: [TlpeSavedCardsController],
	providers: [TlpeSavedCardsService],
	exports: [TlpeSavedCardsService],
})
export class TlpeSavedCardsModule {}
