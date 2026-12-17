import { Module } from "@nestjs/common"

import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"
import { EventsModule } from "@/modules/v1/events/events.module"
import { FilesModule } from "@/modules/v1/files/files.module"
import { IntegrationModule } from "@/modules/v1/integration/integration.module"

import { HyperbotForwardCron } from "./hyperbot-forward.cron"
import { HypervergeKycReconcileCron } from "./hyperverge-kyc-reconcile.cron"
import { HypervergeKycReconcileService } from "./hyperverge-kyc-reconcile.service"
import { HypervergeManualReviewSyncService } from "./hyperverge-manual-review-sync.service"
import { HypervergeStatusRefreshService } from "./hyperverge-status-refresh.service"
import { HypervergeWebhookController } from "./hyperverge-webhook.controller"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { InhouseKycController, InhouseKycPhoneController } from "./inhouse-kyc.controller"
import { InhouseKycHandoffService } from "./inhouse-kyc-handoff.service"
import {
	AdminInhouseKycReviewController,
	InhouseKycReviewApiController,
} from "./inhouse-kyc-review.controller"
import { InhouseKycReviewService } from "./inhouse-kyc-review.service"
import { InhouseKycService } from "./inhouse-kyc.service"
import { OnboardingController } from "./onboarding.controller"
import { OnboardingService } from "./onboarding.service"

@Module({
	imports: [IntegrationModule, FilesModule, EventsModule],
	controllers: [
		OnboardingController,
		HypervergeWebhookController,
		InhouseKycController,
		InhouseKycPhoneController,
		AdminInhouseKycReviewController,
		InhouseKycReviewApiController,
	],
	providers: [
		OnboardingService,
		HypervergeClient,
		HypervergeKycLogsService,
		HypervergeLivenessService,
		HypervergeWebhookService,
		HypervergeKycReconcileService,
		HypervergeKycReconcileCron,
		HyperbotForwardCron,
		HypervergeStatusRefreshService,
		HypervergeManualReviewSyncService,
		InhouseKycService,
		InhouseKycHandoffService,
		InhouseKycReviewService,
	],
	exports: [OnboardingService, HypervergeClient, HypervergeManualReviewSyncService],
})
export class OnboardingModule {}
