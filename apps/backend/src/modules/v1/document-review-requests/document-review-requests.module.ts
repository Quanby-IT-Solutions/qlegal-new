import { Module } from "@nestjs/common"

import { emailAdapterProvider } from "@/services/email/email-adapter.provider"

import { EventsModule } from "../events/events.module"
import { DocumentReviewRequestsController } from "./document-review-requests.controller"
import { DocumentReviewRequestsService } from "./document-review-requests.service"

@Module({
	imports: [EventsModule],
	controllers: [DocumentReviewRequestsController],
	providers: [DocumentReviewRequestsService, emailAdapterProvider],
	exports: [DocumentReviewRequestsService],
})
export class DocumentReviewRequestsModule {}
