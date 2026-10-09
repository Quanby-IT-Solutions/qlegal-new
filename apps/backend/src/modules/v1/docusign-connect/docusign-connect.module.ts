import { Module } from "@nestjs/common"

import { SessionsModule } from "../sessions/sessions.module"
import { DocusignConnectController } from "./docusign-connect.controller"
import { DocusignConnectService } from "./docusign-connect.service"

@Module({
	imports: [SessionsModule],
	controllers: [DocusignConnectController],
	providers: [DocusignConnectService],
	exports: [DocusignConnectService],
})
export class DocusignConnectModule {}
