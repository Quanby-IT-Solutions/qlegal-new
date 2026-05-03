import { Global, Module } from "@nestjs/common"

import { DoconchainAdapterService } from "./doconchain-adapter.service"

@Global()
@Module({
	providers: [DoconchainAdapterService],
	exports: [DoconchainAdapterService],
})
export class DoconchainModule {}
