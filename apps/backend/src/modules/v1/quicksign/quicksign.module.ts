import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { RegistryModule } from "../registry/registry.module"
import { SessionsModule } from "../sessions/sessions.module"
import { QuicksignController } from "./quicksign.controller"
import { QuicksignService } from "./quicksign.service"

@Module({
	imports: [
		FilesModule,
		EventsModule,
		RegistryModule,
		NotarizedPdfDeliveryModule,
		forwardRef(() => SessionsModule),
	],
	controllers: [QuicksignController],
	providers: [QuicksignService, emailAdapterProvider],
})
export class QuicksignModule {}
