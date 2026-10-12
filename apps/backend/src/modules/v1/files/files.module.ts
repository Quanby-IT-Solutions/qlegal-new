import { Module } from "@nestjs/common"

import { env } from "@/config/env.config"
import { FileObjectTenancyGuard } from "@/shared/guards/file-object-tenancy.guard"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { AbandonedUploadsCron } from "./abandoned-uploads.cron"
import { AiCompressionAgentService } from "./ai-compression-agent.service"
import { createFileStorageAdapter, FILE_STORAGE_ADAPTER } from "./file-storage.adapter"
import { FilesController } from "./files.controller"
import { FilesService } from "./files.service"
import { ProfilePhotosController } from "./profile-photos.controller"
import { ResumableUploadsService } from "./resumable-uploads.service"

@Module({
	controllers: [FilesController, ProfilePhotosController],
	exports: [FilesService, ResumableUploadsService, FILE_STORAGE_ADAPTER],
	providers: [
		FilesService,
		ResumableUploadsService,
		AbandonedUploadsCron,
		AiCompressionAgentService,
		FileObjectTenancyGuard,
		QlegalSessionGuard,
		{
			provide: FILE_STORAGE_ADAPTER,
			useFactory: () => createFileStorageAdapter(env),
		},
	],
})
export class FilesModule {}
