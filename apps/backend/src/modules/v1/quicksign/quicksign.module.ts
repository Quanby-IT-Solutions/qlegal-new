import { forwardRef, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { NotarizedPdfDeliveryModule } from "@/services/email/notarized-pdf-delivery.module"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"

import { EnpDocumentTypesModule } from "../enp-document-types/enp-document-types.module"
import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { RegistryModule } from "../registry/registry.module"
import { QuicksignNotarizedController } from "./quicksign-notarized.controller"
import { QuicksignController } from "./quicksign.controller"
import { QuicksignService } from "./quicksign.service"

@Module({
	imports: [
		FilesModule,
		EnpDocumentTypesModule,
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../ien-attestation/ien-attestation.module").IenAttestationModule
		),
		EventsModule,
		RegistryModule,
		NotarizedPdfDeliveryModule,
		NotarizedPdfArchiveModule,
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../appointments/appointments.module").AppointmentsModule
		),
		forwardRef(
			() =>
				// eslint-disable-next-line @typescript-eslint/no-require-imports
				require("../sessions/sessions.module").SessionsModule
		),
	],
	controllers: [QuicksignController, QuicksignNotarizedController],
	providers: [QuicksignService, emailAdapterProvider],
	exports: [QuicksignService],
})
export class QuicksignModule {}
