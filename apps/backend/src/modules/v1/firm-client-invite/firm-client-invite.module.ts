import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"
import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { FirmClientInviteController } from "./firm-client-invite.controller"
import { FirmClientInviteService } from "./firm-client-invite.service"

@Module({
	imports: [FilesModule],
	controllers: [FirmClientInviteController],
	providers: [FirmClientInviteService, emailAdapterProvider],
	exports: [FirmClientInviteService],
})
export class FirmClientInviteModule {}
