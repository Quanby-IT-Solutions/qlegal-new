import { Logger, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { env } from "@/config/env.config"
import { FileObjectTenancyGuard } from "@/shared/guards/file-object-tenancy.guard"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { QuoteExternalPaymentModule } from "../quote-external-payment/quote-external-payment.module"
import { AbandonedUploadsCron } from "./abandoned-uploads.cron"
import { AiCompressionAgentService } from "./ai-compression-agent.service"
import {
	createFileStorageAdapter,
	describeFileStorage,
	FILE_STORAGE_ADAPTER,
} from "./file-storage.adapter"
import { FilesController } from "./files.controller"
import { FilesService } from "./files.service"
import { OrgLogosController } from "./org-logos.controller"
import { ProfilePhotosController } from "./profile-photos.controller"
import { ResumableUploadsService } from "./resumable-uploads.service"

const fileStorageLog = new Logger("FileStorage")

@Module({
	imports: [QuoteExternalPaymentModule],
	controllers: [FilesController, ProfilePhotosController, OrgLogosController],
	exports: [FilesService, ResumableUploadsService, FILE_STORAGE_ADAPTER],
	providers: [
		FilesService,
		ResumableUploadsService,
		AbandonedUploadsCron,
		AiCompressionAgentService,
		FileObjectTenancyGuard,
		QlegalSessionGuard,
		emailAdapterProvider,
		{
			provide: FILE_STORAGE_ADAPTER,
			useFactory: () => {
				fileStorageLog.log(`File storage: ${describeFileStorage(env)}`)
				return createFileStorageAdapter(env)
			},
		},
	],
})
export class FilesModule {}
