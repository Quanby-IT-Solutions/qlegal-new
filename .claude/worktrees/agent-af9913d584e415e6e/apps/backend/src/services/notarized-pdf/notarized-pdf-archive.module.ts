import { Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"
import { FilesModule } from "@/modules/v1/files/files.module"

import { IntegratedNotarizedBundleService } from "./integrated-notarized-bundle.service"
import { NotarizedPdfArchiveService } from "./notarized-pdf-archive.service"

@Module({
	imports: [FilesModule, DoconchainModule],
	providers: [IntegratedNotarizedBundleService, NotarizedPdfArchiveService],
	exports: [IntegratedNotarizedBundleService, NotarizedPdfArchiveService],
})
export class NotarizedPdfArchiveModule {}
