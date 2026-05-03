import { Module } from "@nestjs/common"

import { EventsGateway } from "./events.gateway"
import { EventsService } from "./events.service"
import { EventsWsMetricsService } from "./events-ws.metrics"

@Module({
	providers: [EventsWsMetricsService, EventsService, EventsGateway],
	exports: [EventsService],
})
export class EventsModule {}
