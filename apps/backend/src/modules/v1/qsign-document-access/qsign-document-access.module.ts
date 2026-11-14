import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"

import { QsignDocumentAccessHttpController } from "./qsign-document-access.http.controller"
import { QsignDocumentAccessService } from "./qsign-document-access.service"

/** In-house document access gate and verification page API for qsign-sealed documents. */
@Module({
	imports: [FilesModule],
	controllers: [QsignDocumentAccessHttpController],
	providers: [QsignDocumentAccessService],
})
export class QsignDocumentAccessModule {}
