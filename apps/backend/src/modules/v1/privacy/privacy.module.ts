import { Module } from "@nestjs/common"

import { AppleAccountRevoker } from "./apple-account-revoker.service"
import { PrivacyController } from "./privacy.controller"
import { PrivacyService } from "./privacy.service"

@Module({
	controllers: [PrivacyController],
	providers: [PrivacyService, AppleAccountRevoker],
	exports: [PrivacyService],
})
export class PrivacyModule {}
