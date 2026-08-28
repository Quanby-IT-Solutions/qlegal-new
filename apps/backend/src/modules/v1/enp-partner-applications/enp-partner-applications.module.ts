import { Module } from "@nestjs/common"

import { OnboardingPartnersModule } from "../onboarding-partners/onboarding-partners.module"
import { EnpPartnerApplicationsController } from "./enp-partner-applications.controller"
import { EnpPartnerApplicationsService } from "./enp-partner-applications.service"

@Module({
	imports: [OnboardingPartnersModule],
	controllers: [EnpPartnerApplicationsController],
	providers: [EnpPartnerApplicationsService],
})
export class EnpPartnerApplicationsModule {}
