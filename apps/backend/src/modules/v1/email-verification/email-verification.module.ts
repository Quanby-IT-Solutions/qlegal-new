import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { FirmClientInviteModule } from "../firm-client-invite/firm-client-invite.module"
import { EmailVerificationController } from "./email-verification.controller"
import { EmailVerificationHttpController } from "./email-verification.http.controller"
import { EmailVerificationService } from "./email-verification.service"

@Module({
	imports: [FirmClientInviteModule],
	controllers: [EmailVerificationController, EmailVerificationHttpController],
	providers: [EmailVerificationService, emailAdapterProvider],
})
export class EmailVerificationModule {}
