import { Module } from "@nestjs/common"

import { SubOrgAdminInviteController } from "./sub-org-admin-invite.controller"
import { SubOrgAdminInviteService } from "./sub-org-admin-invite.service"

@Module({
	controllers: [SubOrgAdminInviteController],
	providers: [SubOrgAdminInviteService],
	exports: [SubOrgAdminInviteService],
})
export class SubOrgAdminInviteModule {}
