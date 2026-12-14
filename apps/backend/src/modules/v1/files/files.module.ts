import { Logger, Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { env } from "@/config/env.config"
import { FileObjectTenancyGuard } from "@/shared/guards/file-object-tenancy.guard"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { QuoteExternalPaymentModule } from "../quote-external-payment/quote-external-payment.module"
import { AiCompressionAgentService } from "./ai-compression-agent.service"
import {
	createFileStorageAdapter,
	describeFileStorage,
	FILE_STORAGE_ADAPTER,
} from "./file-storage.adapter"
import { GotenbergService } from "./gotenberg.service"
import { FilesController } from "./files.controller"
import { FilesService } from "./files.service"
import { OrgLogosController } from "./org-logos.controller"
import { ProfilePhotosController } from "./profile-photos.controller"

const fileStorageLog = new Logger("FileStorage")

@Module({
	imports: [QuoteExternalPaymentModule],
	controllers: [FilesController, ProfilePhotosController, OrgLogosController],
	exports: [FilesService, FILE_STORAGE_ADAPTER, GotenbergService],
	providers: [
		FilesService,
		AiCompressionAgentService,
		GotenbergService,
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
