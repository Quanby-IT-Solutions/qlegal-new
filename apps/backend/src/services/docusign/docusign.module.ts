import { Global, Module } from "@nestjs/common"

import { DocusignAuthService } from "./docusign-auth.service"
import { DocusignEsignService } from "./docusign-esign.service"

@Global()
@Module({
	providers: [DocusignAuthService, DocusignEsignService],
	exports: [DocusignAuthService, DocusignEsignService],
})
export class DocusignModule {}
