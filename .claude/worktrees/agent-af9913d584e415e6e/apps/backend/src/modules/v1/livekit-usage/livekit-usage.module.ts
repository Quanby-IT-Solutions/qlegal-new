import { Module } from "@nestjs/common"

import { LivekitUsageController } from "./livekit-usage.controller"
import { LivekitUsageService } from "./livekit-usage.service"
import { LivekitWebhookController } from "./livekit-webhook.controller"
import { LivekitWebhookService } from "./livekit-webhook.service"

@Module({
	controllers: [LivekitUsageController, LivekitWebhookController],
	providers: [LivekitUsageService, LivekitWebhookService],
	exports: [LivekitUsageService],
})
export class LivekitUsageModule {}
