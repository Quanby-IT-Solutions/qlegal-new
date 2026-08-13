import { Module } from "@nestjs/common"

import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { TokensModule } from "../tokens/tokens.module"
import { AuthProfileController } from "./auth-profile.controller"
import { AuthProfileService } from "./auth-profile.service"
import { EnpScCommissionSyncCron } from "./enp-sc-commission-sync.cron"

@Module({
	imports: [TokensModule, DoconchainInviteModule],
	controllers: [AuthProfileController],
	providers: [AuthProfileService, EnpScCommissionSyncCron],
})
export class AuthProfileModule {}
