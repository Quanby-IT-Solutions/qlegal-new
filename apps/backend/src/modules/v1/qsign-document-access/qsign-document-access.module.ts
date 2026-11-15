import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"

import { QsignDocumentAccessHttpController } from "./qsign-document-access.http.controller"
import { QsignDocumentAccessService } from "./qsign-document-access.service"
import { QsignDocumentVerificationHttpController } from "./qsign-document-verification.http.controller"
import { QsignDocumentVerificationService } from "./qsign-document-verification.service"

/**
 * In-house document access gate and verification page API for qsign-sealed documents:
 * Tier 1 public verification (`/document-verification`) and the parties' gated record
 * (`/document-access`).
 */
@Module({
	imports: [FilesModule],
	controllers: [QsignDocumentVerificationHttpController, QsignDocumentAccessHttpController],
	providers: [QsignDocumentAccessService, QsignDocumentVerificationService],
})
export class QsignDocumentAccessModule {}
