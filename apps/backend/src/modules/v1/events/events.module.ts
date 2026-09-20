import { Module } from "@nestjs/common"

import { EventsWsMetricsService } from "./events-ws.metrics"
import { EventsGateway } from "./events.gateway"
import { EventsService } from "./events.service"
import { EnpPresenceService } from "./enp-presence.service"

@Module({
	providers: [EventsWsMetricsService, EventsService, EnpPresenceService, EventsGateway],
	exports: [EventsService, EnpPresenceService],
})
export class EventsModule {}
