import { Module } from "@nestjs/common"

import { NotarizationLogsController } from "./notarization-logs.controller"
import { NotarizationLogsService } from "./notarization-logs.service"

@Module({
	controllers: [NotarizationLogsController],
	providers: [NotarizationLogsService],
})
export class NotarizationLogsModule {}
