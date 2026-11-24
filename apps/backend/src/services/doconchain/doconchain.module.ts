import { Global, Module } from "@nestjs/common"

import { AdobeSignModule } from "@/services/adobe-sign/adobe-sign.module"
import { DocusignModule } from "@/services/docusign/docusign.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { FilesModule } from "@/modules/v1/files/files.module"

import { DoconchainAdapterService } from "./doconchain-adapter.service"
import { DoconchainProjectProvisionService } from "./doconchain-project-provision.service"

@Global()
@Module({
	imports: [FilesModule, DocusignModule, AdobeSignModule],
	providers: [
		DoconchainAdapterService,
		DoconchainProjectProvisionService,
		HypervergeKycLogsService,
	],
	exports: [DoconchainAdapterService, DoconchainProjectProvisionService],
})
export class DoconchainModule {}
