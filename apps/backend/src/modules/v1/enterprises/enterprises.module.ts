import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { EnterpriseEnpInviteController, EnterprisesController } from "./enterprises.controller"
import { EnterprisesService } from "./enterprises.service"

@Module({
	imports: [DoconchainInviteModule],
	controllers: [EnterprisesController, EnterpriseEnpInviteController],
	providers: [EnterprisesService, emailAdapterProvider],
})
export class EnterprisesModule {}
