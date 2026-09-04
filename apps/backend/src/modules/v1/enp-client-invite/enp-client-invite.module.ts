import { Module } from "@nestjs/common"

import { EnpClientInviteController } from "./enp-client-invite.controller"
import { EnpClientInviteService } from "./enp-client-invite.service"

@Module({
	controllers: [EnpClientInviteController],
	providers: [EnpClientInviteService],
	exports: [EnpClientInviteService],
})
export class EnpClientInviteModule {}
