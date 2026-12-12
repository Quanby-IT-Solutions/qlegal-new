import { Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"
import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"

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
import { AdminManualIdentityController } from "./admin-manual-identity.controller"
import { AdminManualIdentityService } from "./admin-manual-identity.service"
import { AdminNotarizedDocumentBackfillService } from "./admin-notarized-document-backfill.service"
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
		DoconchainModule,
		FirmClientInviteModule,
		AuthProfileModule,
		AppointmentsModule,
		ExternalApiModule,
		OnboardingModule,
		FilesModule,
		NotarizedPdfArchiveModule,
	],
	controllers: [AdminController, AdminProfessionalsController, AdminManualIdentityController],
	providers: [
		AdminService,
		AdminProfessionalsService,
		AdminManualIdentityService,
		AdminNotarizedDocumentBackfillService,
		NpnCommissionVerificationService,
		emailAdapterProvider,
	],
})
export class AdminModule {}
