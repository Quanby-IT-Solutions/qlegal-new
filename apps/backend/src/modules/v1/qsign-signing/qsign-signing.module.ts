import { Module } from "@nestjs/common"

import { FilesModule } from "../files/files.module"
import { QsignSigningController } from "./qsign-signing.controller"
import { QsignSigningService } from "./qsign-signing.service"

@Module({
	imports: [FilesModule],
	controllers: [QsignSigningController],
	providers: [QsignSigningService],
	exports: [QsignSigningService],
})
export class QsignSigningModule {}
