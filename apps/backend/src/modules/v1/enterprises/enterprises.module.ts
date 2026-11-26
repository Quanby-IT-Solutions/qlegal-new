import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { FilesModule } from "../files/files.module"
import { FirmClientInviteModule } from "../firm-client-invite/firm-client-invite.module"
import { EnterpriseNetworkService } from "./enterprise-network.service"
import {
	EnterpriseEnpInviteController,
	EnterpriseLinkInviteController,
	EnterprisesController,
} from "./enterprises.controller"
import { EnterprisesService } from "./enterprises.service"

@Module({
	imports: [DoconchainInviteModule, FilesModule, FirmClientInviteModule],
	controllers: [
		EnterprisesController,
		EnterpriseEnpInviteController,
		EnterpriseLinkInviteController,
	],
	providers: [EnterprisesService, EnterpriseNetworkService, emailAdapterProvider],
})
export class EnterprisesModule {}
