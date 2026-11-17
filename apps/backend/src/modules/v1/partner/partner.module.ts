import { Module } from "@nestjs/common"

import { NotarizedPdfArchiveModule } from "@/services/notarized-pdf/notarized-pdf-archive.module"
import { DocumentReviewRequestsModule } from "@/modules/v1/document-review-requests/document-review-requests.module"
import { IntegrationApiKeyGuard } from "@/modules/v1/external-api/integration-api-key.guard"
import { FilesModule } from "@/modules/v1/files/files.module"
import { PartnerWebhooksModule } from "@/modules/v1/partner-webhooks/partner-webhooks.module"

import { DmsUserProvisioningService } from "./dms-user-provisioning.service"
import { PartnerDocumentsController } from "./partner-documents.controller"
import { PartnerDocumentsCron } from "./partner-documents.cron"
import { PartnerDocumentsService } from "./partner-documents.service"
import { PartnerIdentitySyncCron } from "./partner-identity-sync.cron"
import {
	PartnerLinkConsentController,
	PartnerLinkingController,
} from "./partner-linking.controller"
import { PartnerLinkingCron } from "./partner-linking.cron"
import { PartnerLinkingService } from "./partner-linking.service"
import { PartnerConnectController, PartnerController } from "./partner.controller"
import { PartnerService } from "./partner.service"
import { RmsDocumentCertificatesService } from "./rms-document-certificates.service"
import { RmsDocumentReturnsService } from "./rms-document-returns.service"
import { RmsDocumentStatusService } from "./rms-document-status.service"

@Module({
	imports: [
		PartnerWebhooksModule,
		FilesModule,
		DocumentReviewRequestsModule,
		NotarizedPdfArchiveModule,
	],
	controllers: [
		PartnerController,
		PartnerConnectController,
		PartnerDocumentsController,
		PartnerLinkingController,
		PartnerLinkConsentController,
	],
	providers: [
		RmsDocumentReturnsService,
		RmsDocumentCertificatesService,
		RmsDocumentStatusService,
		PartnerService,
		PartnerLinkingService,
		PartnerLinkingCron,
		PartnerDocumentsService,
		PartnerIdentitySyncCron,
		PartnerDocumentsCron,
		IntegrationApiKeyGuard,
		DmsUserProvisioningService,
	],
	exports: [DmsUserProvisioningService],
})
export class PartnerModule {}
