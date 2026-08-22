import { Module } from "@nestjs/common"

import { DocumentReviewRequestsModule } from "@/modules/v1/document-review-requests/document-review-requests.module"
import { EventsModule } from "@/modules/v1/events/events.module"
import { FirmClientInviteModule } from "@/modules/v1/firm-client-invite/firm-client-invite.module"
import { FilesModule } from "@/modules/v1/files/files.module"
import { LegalTemplatesModule } from "@/modules/v1/legal-templates/legal-templates.module"

import { EnterpriseIntakeController } from "./enterprise-intake.controller"
import { EnterpriseIntakeService } from "./enterprise-intake.service"

@Module({
	imports: [
		FirmClientInviteModule,
		LegalTemplatesModule,
		DocumentReviewRequestsModule,
		FilesModule,
		EventsModule,
	],
	controllers: [EnterpriseIntakeController],
	providers: [EnterpriseIntakeService],
})
export class EnterpriseIntakeModule {}
