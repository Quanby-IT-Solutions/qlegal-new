import { Global, Module, OnModuleInit } from "@nestjs/common"

import { RedisService } from "@/common/redis/redis.service"
import { DocusignModule } from "@/services/docusign/docusign.module"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { FilesModule } from "@/modules/v1/files/files.module"

import { DoconchainAdapterService } from "./doconchain-adapter.service"
import { DoconchainProjectProvisionService } from "./doconchain-project-provision.service"
import { configureDoconchainGateway } from "./lib/doconchain-gateway"

@Global()
@Module({
	imports: [FilesModule, DocusignModule],
	providers: [DoconchainAdapterService, DoconchainProjectProvisionService, HypervergeKycLogsService],
	exports: [DoconchainAdapterService, DoconchainProjectProvisionService],
})
export class DoconchainModule implements OnModuleInit {
	constructor(private readonly redis: RedisService) {}

	/** Share the DocOnChain request budget across replicas when Redis is configured. */
	onModuleInit(): void {
		configureDoconchainGateway({ redis: this.redis.getClient() })
	}
}
