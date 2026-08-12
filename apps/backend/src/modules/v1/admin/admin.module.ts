import { Module } from "@nestjs/common"

import { ChatbotModule } from "../chatbot/chatbot.module"
import { PaymentsModule } from "../payments/payments.module"
import { WalletModule } from "../wallet/wallet.module"
import { AdminController } from "./admin.controller"
import { AdminService } from "./admin.service"

@Module({
	imports: [PaymentsModule, WalletModule, ChatbotModule],
	controllers: [AdminController],
	providers: [AdminService],
})
export class AdminModule {}
