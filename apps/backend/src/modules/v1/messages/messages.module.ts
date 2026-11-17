import { Module } from "@nestjs/common"

import { ContentFilterModule } from "@/common/content-filter/content-filter.module"

import { EventsModule } from "../events/events.module"
import { FilesModule } from "../files/files.module"
import { MessagesController } from "./messages.controller"
import { MessagesService } from "./messages.service"

@Module({
	imports: [EventsModule, ContentFilterModule, FilesModule],
	controllers: [MessagesController],
	providers: [MessagesService],
	exports: [MessagesService],
})
export class MessagesModule {}
