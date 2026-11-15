import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"

import { QsignDocumentAccessHttpController } from "./qsign-document-access.http.controller"
import { QsignDocumentAccessService } from "./qsign-document-access.service"
import { QsignDocumentVerificationHttpController } from "./qsign-document-verification.http.controller"
import { QsignDocumentVerificationService } from "./qsign-document-verification.service"
import { QsignDocumentViewSettingHttpController } from "./qsign-document-view-setting.http.controller"
import { QsignDocumentViewSettingService } from "./qsign-document-view-setting.service"

/**
 * In-house document access gate and verification page API for qsign-sealed documents:
 * Tier 1 public verification (`/document-verification`), the principal's "who can view"
 * setting (`/document-verification/{code}/view-setting`) and the parties' gated record
 * (`/document-access`).
 */
@Module({
	imports: [FilesModule],
	controllers: [
		QsignDocumentViewSettingHttpController,
		QsignDocumentVerificationHttpController,
		QsignDocumentAccessHttpController,
	],
	providers: [
		QsignDocumentAccessService,
		QsignDocumentVerificationService,
		QsignDocumentViewSettingService,
	],
})
export class QsignDocumentAccessModule {}
