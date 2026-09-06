import { forwardRef, Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { EnbBackupModule } from "@/common/enb-backup/enb-backup.module"
import { AppointmentsModule } from "@/modules/v1/appointments/appointments.module"
import { EnbAccessPaymentModule } from "@/modules/v1/enb-access/enb-access-payment.module"
import { EventsModule } from "@/modules/v1/events/events.module"
import { FilesModule } from "@/modules/v1/files/files.module"

import { RegistryActNotarizedController } from "./registry-act-notarized.controller"
import { RegistryController } from "./registry.controller"
import { RegistryService } from "./registry.service"

@Module({
	imports: [
		EnbBackupModule,
		DoconchainModule,
		FilesModule,
		NotarizedPdfArchiveModule,
		EnbAccessPaymentModule,
		EventsModule,
		forwardRef(() => AppointmentsModule),
		// Lazy require avoids a circular value import with SessionsModule at load time.
		forwardRef(() => require("../sessions/sessions.module").SessionsModule),
	],
	controllers: [RegistryController, RegistryActNotarizedController],
	providers: [RegistryService, HypervergeKycLogsService],
	exports: [RegistryService],
})
export class RegistryModule {}
