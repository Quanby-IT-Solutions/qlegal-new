import { Module } from "@nestjs/common"

import { ConsultationLogsController } from "./consultation-logs.controller"
import { ConsultationLogsService } from "./consultation-logs.service"

@Module({
	controllers: [ConsultationLogsController],
	providers: [ConsultationLogsService],
})
export class ConsultationLogsModule {}
