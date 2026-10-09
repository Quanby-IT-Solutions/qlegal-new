import { Module } from "@nestjs/common"

import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"
import { EventsModule } from "@/modules/v1/events/events.module"
import { FilesModule } from "@/modules/v1/files/files.module"
import { IntegrationModule } from "@/modules/v1/integration/integration.module"

import { TokensModule } from "../tokens/tokens.module"
import { AccountRegistrationHttpController } from "./account-registration.http.controller"
import { AccountRegistrationService } from "./account-registration.service"
import { HypervergeKycReconcileCron } from "./hyperverge-kyc-reconcile.cron"
import { HypervergeKycReconcileService } from "./hyperverge-kyc-reconcile.service"
import { HypervergeStatusRefreshService } from "./hyperverge-status-refresh.service"
import { HypervergeWebhookController } from "./hyperverge-webhook.controller"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { OnboardingController } from "./onboarding.controller"
import { OnboardingService } from "./onboarding.service"

@Module({
	imports: [IntegrationModule, TokensModule, FilesModule, EventsModule],
	controllers: [
		OnboardingController,
		HypervergeWebhookController,
		AccountRegistrationHttpController,
	],
	providers: [
		OnboardingService,
		AccountRegistrationService,
		HypervergeClient,
		HypervergeKycLogsService,
		HypervergeLivenessService,
		HypervergeWebhookService,
		HypervergeKycReconcileService,
		HypervergeKycReconcileCron,
		HypervergeStatusRefreshService,
	],
	exports: [OnboardingService, HypervergeClient],
})
export class OnboardingModule {}
