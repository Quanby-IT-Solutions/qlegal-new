import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"

import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { FirmClientInviteModule } from "../firm-client-invite/firm-client-invite.module"
import { TokensModule } from "../tokens/tokens.module"
import { AuthProfileController } from "./auth-profile.controller"
import { AuthProfileService } from "./auth-profile.service"
import { EnpScCommissionSyncCron } from "./enp-sc-commission-sync.cron"
import { ExpireIdentityCron } from "./expire-identity.cron"

@Module({
	imports: [TokensModule, DoconchainInviteModule, FirmClientInviteModule],
	controllers: [AuthProfileController],
	providers: [
		AuthProfileService,
		EnpScCommissionSyncCron,
		ExpireIdentityCron,
		HypervergeLivenessService,
		emailAdapterProvider,
	],
	exports: [AuthProfileService],
})
export class AuthProfileModule {}
