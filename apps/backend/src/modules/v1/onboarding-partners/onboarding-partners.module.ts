import { Module } from "@nestjs/common"

import { OnboardingPartnersController } from "./onboarding-partners.controller"
import { OnboardingPartnersService } from "./onboarding-partners.service"

@Module({
	controllers: [OnboardingPartnersController],
	providers: [OnboardingPartnersService],
	exports: [OnboardingPartnersService],
})
export class OnboardingPartnersModule {}
