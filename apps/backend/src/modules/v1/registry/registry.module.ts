import { forwardRef, Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { EnbBackupModule } from "@/common/enb-backup/enb-backup.module"
import { AppointmentsModule } from "@/modules/v1/appointments/appointments.module"
import { FilesModule } from "@/modules/v1/files/files.module"
import { EnbAccessPaymentModule } from "@/modules/v1/enb-access/enb-access-payment.module"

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
		forwardRef(() => AppointmentsModule),
	],
	controllers: [RegistryController, RegistryActNotarizedController],
	providers: [RegistryService],
	exports: [RegistryService],
})
export class RegistryModule {}
