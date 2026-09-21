import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { TlpeModule } from "@/services/tlpe/tlpe.module"

import { EventsModule } from "../events/events.module"
import { SubOrgTokensController } from "./sub-org-tokens.controller"
import { SubOrgTokensService } from "./sub-org-tokens.service"

@Module({
	imports: [EventsModule, TlpeModule],
	controllers: [SubOrgTokensController],
	providers: [SubOrgTokensService, emailAdapterProvider],
	exports: [SubOrgTokensService],
})
export class SubOrgTokensModule {}
