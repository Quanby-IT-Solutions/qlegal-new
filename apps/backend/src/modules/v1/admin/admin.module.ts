import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { AppointmentsModule } from "../appointments/appointments.module"
import { AuthProfileModule } from "../auth-profile/auth-profile.module"
import { ChatbotModule } from "../chatbot/chatbot.module"
import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { EventsModule } from "../events/events.module"
import { ExternalApiModule } from "../external-api/external-api.module"
import { FilesModule } from "../files/files.module"
import { FirmClientInviteModule } from "../firm-client-invite/firm-client-invite.module"
import { OnboardingModule } from "../onboarding/onboarding.module"
import { PaymentsModule } from "../payments/payments.module"
import { WalletModule } from "../wallet/wallet.module"
import { AdminProfessionalsController } from "./admin-professionals.controller"
import { AdminProfessionalsService } from "./admin-professionals.service"
import { AdminController } from "./admin.controller"
import { AdminService } from "./admin.service"
import { NpnCommissionVerificationService } from "./lib/npn-commission-verification.service"

@Module({
	imports: [
		EventsModule,
		PaymentsModule,
		WalletModule,
		ChatbotModule,
		DoconchainInviteModule,
		FirmClientInviteModule,
		AuthProfileModule,
		AppointmentsModule,
		ExternalApiModule,
		OnboardingModule,
		FilesModule,
	],
	controllers: [AdminController, AdminProfessionalsController],
	providers: [
		AdminService,
		AdminProfessionalsService,
		NpnCommissionVerificationService,
		emailAdapterProvider,
	],
})
export class AdminModule {}
