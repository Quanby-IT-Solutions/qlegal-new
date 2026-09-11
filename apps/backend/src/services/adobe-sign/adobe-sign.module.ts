import { Global, Module } from "@nestjs/common"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignOAuthController } from "./adobe-sign-oauth.controller"
import { AdobeSignService } from "./adobe-sign.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"

@Global()
@Module({
	controllers: [AdobeSignOAuthController],
	providers: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
	exports: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
})
export class AdobeSignModule {}
