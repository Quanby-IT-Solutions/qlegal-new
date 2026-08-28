import { Module } from "@nestjs/common"

import { DoconchainInviteModule } from "../doconchain-invite/doconchain-invite.module"
import { FirmClientInviteModule } from "../firm-client-invite/firm-client-invite.module"
import { OnboardingPartnersModule } from "../onboarding-partners/onboarding-partners.module"
import { TokensModule } from "../tokens/tokens.module"
import { AuthProfileController } from "./auth-profile.controller"
import { AuthProfileService } from "./auth-profile.service"
import { EnpScCommissionSyncCron } from "./enp-sc-commission-sync.cron"
import { ExpireIdentityCron } from "./expire-identity.cron"

@Module({
	imports: [TokensModule, DoconchainInviteModule, FirmClientInviteModule, OnboardingPartnersModule],
	controllers: [AuthProfileController],
	providers: [AuthProfileService, EnpScCommissionSyncCron, ExpireIdentityCron],
	exports: [AuthProfileService],
})
export class AuthProfileModule {}
