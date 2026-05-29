import { Global, Module } from "@nestjs/common"

import { LmsClient } from "./lms.client"
import { LmsSyncService } from "./lms-sync.service"

@Global()
@Module({
	providers: [LmsClient, LmsSyncService],
	exports: [LmsClient, LmsSyncService],
})
export class LmsModule {}
