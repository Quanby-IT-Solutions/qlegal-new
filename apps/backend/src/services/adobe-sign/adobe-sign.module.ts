import { Global, Module } from "@nestjs/common"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignOAuthController } from "./adobe-sign-oauth.controller"
import { AdobeSignSubOrgOAuthController } from "./adobe-sign-sub-org-oauth.controller"
import { AdobeSignService } from "./adobe-sign.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"

@Global()
@Module({
	controllers: [AdobeSignOAuthController, AdobeSignSubOrgOAuthController],
	providers: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
	exports: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
})
export class AdobeSignModule {}
