import { forwardRef, Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"
import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { EnbBackupModule } from "@/common/enb-backup/enb-backup.module"
import { AppointmentsModule } from "@/modules/v1/appointments/appointments.module"
import { EnbAccessPaymentModule } from "@/modules/v1/enb-access/enb-access-payment.module"
import { EventsModule } from "@/modules/v1/events/events.module"
import { FilesModule } from "@/modules/v1/files/files.module"
import { QuoteEinvoiceModule } from "@/modules/v1/quote-einvoice/quote-einvoice.module"
import { TokensModule } from "@/modules/v1/tokens/tokens.module"

import { RegistryActNotarizedController } from "./registry-act-notarized.controller"
import { RegistryScAutoSyncCron } from "./registry-sc-auto-sync.cron"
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
		QuoteEinvoiceModule,
		TokensModule,
		forwardRef(() => AppointmentsModule),
	],
	controllers: [RegistryController, RegistryActNotarizedController],
	providers: [
		RegistryService,
		HypervergeKycLogsService,
		RegistryScAutoSyncCron,
		emailAdapterProvider,
	],
	exports: [RegistryService],
})
export class RegistryModule {}
