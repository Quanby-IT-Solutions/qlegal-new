import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { FilesModule } from "@/modules/v1/files/files.module"

import { QsignDocumentAccessHttpController } from "./qsign-document-access.http.controller"
import { QsignDocumentAccessService } from "./qsign-document-access.service"
import { QsignDocumentVerificationHttpController } from "./qsign-document-verification.http.controller"
import { QsignDocumentVerificationService } from "./qsign-document-verification.service"
import { QsignDocumentViewSettingHttpController } from "./qsign-document-view-setting.http.controller"
import { QsignDocumentViewSettingService } from "./qsign-document-view-setting.service"
import { QsignVerificationTrailHttpController } from "./qsign-verification-trail.http.controller"
import { QsignVerificationTrailService } from "./qsign-verification-trail.service"
import { QsignVerifierCodeHttpController } from "./qsign-verifier-code.http.controller"
import { QsignVerifierCodeService } from "./qsign-verifier-code.service"

/**
 * In-house document access gate and verification page API for qsign-sealed documents:
 * Tier 1 public verification (`/document-verification`), the principal's "who can view"
 * setting (`/document-verification/{code}/view-setting`), the Tier 2 email one-time code
 * (`/document-verification/{code}/view-code`), the verification trail and its export
 * (`/document-verification/{code}/trail`) and the gated record (`/document-access`).
 */
@Module({
	imports: [FilesModule],
	controllers: [
		QsignDocumentViewSettingHttpController,
		QsignVerifierCodeHttpController,
		QsignVerificationTrailHttpController,
		QsignDocumentVerificationHttpController,
		QsignDocumentAccessHttpController,
	],
	providers: [
		HypervergeKycLogsService,
		QsignDocumentAccessService,
		QsignDocumentVerificationService,
		QsignDocumentViewSettingService,
		QsignVerifierCodeService,
		QsignVerificationTrailService,
		emailAdapterProvider,
	],
	// The public upload route (`POST /verify/document/upload`) reuses the hash lookup.
	exports: [QsignDocumentVerificationService],
})
export class QsignDocumentAccessModule {}
