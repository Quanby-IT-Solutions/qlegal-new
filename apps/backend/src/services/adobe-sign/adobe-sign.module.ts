import { Global, Module } from "@nestjs/common"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignOAuthController } from "./adobe-sign-oauth.controller"
import { AdobeSignService } from "./adobe-sign.service"

@Global()
@Module({
	controllers: [AdobeSignOAuthController],
	providers: [AdobeSignAuthService, AdobeSignService],
	exports: [AdobeSignAuthService, AdobeSignService],
})
export class AdobeSignModule {}
