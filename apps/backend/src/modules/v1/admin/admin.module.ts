import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { ChatbotModule } from "../chatbot/chatbot.module"
import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { PaymentsModule } from "../payments/payments.module"
import { WalletModule } from "../wallet/wallet.module"
import { AdminController } from "./admin.controller"
import { AdminService } from "./admin.service"

@Module({
	imports: [PaymentsModule, WalletModule, ChatbotModule, DoconchainInviteModule],
	controllers: [AdminController],
	providers: [AdminService, emailAdapterProvider],
})
export class AdminModule {}
