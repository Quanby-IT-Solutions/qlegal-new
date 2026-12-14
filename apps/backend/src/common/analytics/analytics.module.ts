import { Global, Module } from "@nestjs/common"
import { APP_INTERCEPTOR } from "@nestjs/core"

import { AnalyticsErrorInterceptor, AnalyticsWebhookService } from "./analytics-webhook.service"

@Global()
@Module({
	providers: [
		AnalyticsWebhookService,
		{
			provide: APP_INTERCEPTOR,
			useClass: AnalyticsErrorInterceptor,
		},
	],
	exports: [AnalyticsWebhookService],
})
export class AnalyticsModule {}
