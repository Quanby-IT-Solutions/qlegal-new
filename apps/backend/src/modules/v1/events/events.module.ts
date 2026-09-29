import { Module } from "@nestjs/common"

import { PartnerWebhooksModule } from "@/modules/v1/partner-webhooks/partner-webhooks.module"

import { EnpPresenceService } from "./enp-presence.service"
import { EventsWsMetricsService } from "./events-ws.metrics"
import { EventsGateway } from "./events.gateway"
import { EventsService } from "./events.service"

@Module({
	imports: [PartnerWebhooksModule],
	providers: [EventsWsMetricsService, EventsService, EnpPresenceService, EventsGateway],
	exports: [EventsService, EnpPresenceService],
})
export class EventsModule {}
