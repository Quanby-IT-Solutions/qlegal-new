import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { SubOrgTokensController } from "./sub-org-tokens.controller"
import { SubOrgTokensService } from "./sub-org-tokens.service"

@Module({
	imports: [EventsModule],
	controllers: [SubOrgTokensController],
	providers: [SubOrgTokensService, emailAdapterProvider],
	exports: [SubOrgTokensService],
})
export class SubOrgTokensModule {}
