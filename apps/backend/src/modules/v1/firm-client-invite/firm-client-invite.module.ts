import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { FirmClientInviteController } from "./firm-client-invite.controller"
import { FirmClientInviteService } from "./firm-client-invite.service"

@Module({
	controllers: [FirmClientInviteController],
	providers: [FirmClientInviteService, emailAdapterProvider],
	exports: [FirmClientInviteService],
})
export class FirmClientInviteModule {}
