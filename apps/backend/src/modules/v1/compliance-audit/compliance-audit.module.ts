import { Module } from "@nestjs/common"

import { FilesModule } from "../files/files.module"
import { ComplianceAccessLogService } from "./access-log.service"
import { ComplianceAuditController } from "./compliance-audit.controller"
import { ComplianceAuditService } from "./compliance-audit.service"

@Module({
	imports: [FilesModule],
	controllers: [ComplianceAuditController],
	exports: [ComplianceAccessLogService, ComplianceAuditService],
	providers: [ComplianceAccessLogService, ComplianceAuditService],
})
export class ComplianceAuditModule {}
