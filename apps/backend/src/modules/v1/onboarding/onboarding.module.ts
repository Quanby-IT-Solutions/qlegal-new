import { Module } from "@nestjs/common"

import { IntegrationModule } from "@/modules/v1/integration/integration.module"
import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"

import { HypervergeWebhookController } from "./hyperverge-webhook.controller"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { OnboardingController } from "./onboarding.controller"
import { OnboardingService } from "./onboarding.service"

@Module({
	imports: [IntegrationModule],
	controllers: [OnboardingController, HypervergeWebhookController],
	providers: [OnboardingService, HypervergeClient, HypervergeWebhookService],
	exports: [OnboardingService, HypervergeClient],
})
export class OnboardingModule {}
