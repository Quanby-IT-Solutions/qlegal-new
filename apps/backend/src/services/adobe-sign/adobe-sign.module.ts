import { Global, Module } from "@nestjs/common"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignService } from "./adobe-sign.service"

@Global()
@Module({
	providers: [AdobeSignAuthService, AdobeSignService],
	exports: [AdobeSignAuthService, AdobeSignService],
})
export class AdobeSignModule {}
