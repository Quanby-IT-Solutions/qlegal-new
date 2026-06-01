import { Module } from "@nestjs/common"

import { ComplianceAccessLogService } from "./access-log.service"

@Module({
	exports: [ComplianceAccessLogService],
	providers: [ComplianceAccessLogService],
})
export class ComplianceAuditModule {}
