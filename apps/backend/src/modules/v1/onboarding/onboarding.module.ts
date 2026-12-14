import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { HypervergeLivenessService } from "@/services/hyperverge/hyperverge-liveness.service"
import { HypervergeClient } from "@/services/hyperverge/hyperverge.client"
import { EventsModule } from "@/modules/v1/events/events.module"
import { FilesModule } from "@/modules/v1/files/files.module"
import { IntegrationModule } from "@/modules/v1/integration/integration.module"

import { HypervergeKycAutoSyncCron } from "./hyperverge-kyc-auto-sync.cron"
import { HypervergeKycAutoSyncService } from "./hyperverge-kyc-auto-sync.service"
import { HypervergeKycReconcileCron } from "./hyperverge-kyc-reconcile.cron"
import { HypervergeKycReconcileService } from "./hyperverge-kyc-reconcile.service"
import { HypervergeManualReviewSyncService } from "./hyperverge-manual-review-sync.service"
import { HypervergeStatusRefreshService } from "./hyperverge-status-refresh.service"
import { HypervergeWebhookController } from "./hyperverge-webhook.controller"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { KycDecisionNoticeService } from "./kyc-decision-notice.service"
import { OnboardingController } from "./onboarding.controller"
import { OnboardingService } from "./onboarding.service"

@Module({
	imports: [IntegrationModule, FilesModule, EventsModule],
	controllers: [OnboardingController, HypervergeWebhookController],
	providers: [
		OnboardingService,
		HypervergeClient,
		HypervergeKycLogsService,
		HypervergeLivenessService,
		HypervergeWebhookService,
		HypervergeKycReconcileService,
		HypervergeKycReconcileCron,
		HypervergeKycAutoSyncService,
		HypervergeKycAutoSyncCron,
		HypervergeStatusRefreshService,
		HypervergeManualReviewSyncService,
		KycDecisionNoticeService,
		emailAdapterProvider,
	],
	exports: [OnboardingService, HypervergeClient, HypervergeManualReviewSyncService],
})
export class OnboardingModule {}
