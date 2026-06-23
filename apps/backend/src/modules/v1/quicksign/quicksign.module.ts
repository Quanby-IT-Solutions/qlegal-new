import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"

import { AppointmentsModule } from "../appointments/appointments.module"
import { EnpDocumentTypesModule } from "../enp-document-types/enp-document-types.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { IenAttestationModule } from "../ien-attestation/ien-attestation.module"
import { RegistryModule } from "../registry/registry.module"
import { SessionsModule } from "../sessions/sessions.module"
import { QuicksignController } from "./quicksign.controller"
import { QuicksignNotarizedController } from "./quicksign-notarized.controller"
import { QuicksignService } from "./quicksign.service"

@Module({
	imports: [
		FilesModule,
		EnpDocumentTypesModule,
		IenAttestationModule,
		EventsModule,
		RegistryModule,
		NotarizedPdfDeliveryModule,
		NotarizedPdfArchiveModule,
		forwardRef(() => AppointmentsModule),
		forwardRef(() => SessionsModule),
	],
	controllers: [QuicksignController, QuicksignNotarizedController],
	providers: [QuicksignService, emailAdapterProvider],
	exports: [QuicksignService],
})
export class QuicksignModule {}
