import { Module } from "@nestjs/common"

import { EnpPresenceService } from "./enp-presence.service"
import { EventsWsMetricsService } from "./events-ws.metrics"
import { EventsGateway } from "./events.gateway"
import { EventsService } from "./events.service"

@Module({
	providers: [EventsWsMetricsService, EventsService, EnpPresenceService, EventsGateway],
	exports: [EventsService, EnpPresenceService],
})
export class EventsModule {}
