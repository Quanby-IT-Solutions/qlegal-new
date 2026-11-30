import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"
import { SigningModule } from "@/common/signing/signing.module"

import { ComplianceAuditModule } from "../compliance-audit/compliance-audit.module"
import { FilesModule } from "../files/files.module"
import { MessagesModule } from "../messages/messages.module"
import { RegistryModule } from "../registry/registry.module"
import { RevisionDeliveryService } from "./lib/revision-delivery.service"
import { NotarizedRevisionsController } from "./notarized-revisions.controller"
import { NotarizedRevisionsHttpController } from "./notarized-revisions.http.controller"
import { NotarizedRevisionsService } from "./notarized-revisions.service"
import { DocumentRevisionsFlagGuard } from "./revisions-flag.guard"

/** T-015 Super Admin corrected copies of sealed QSign documents. */
@Module({
	imports: [FilesModule, SigningModule, ComplianceAuditModule, MessagesModule, RegistryModule],
	controllers: [NotarizedRevisionsController, NotarizedRevisionsHttpController],
	providers: [
		NotarizedRevisionsService,
		RevisionDeliveryService,
		DocumentRevisionsFlagGuard,
		emailAdapterProvider,
	],
})
export class NotarizedRevisionsModule {}
