import { Module } from "@nestjs/common"

import { DoconchainModule } from "@/services/doconchain/doconchain.module"

import { DoconchainInviteController } from "./doconchain-invite.controller"
import { DoconchainInviteService } from "./doconchain-invite.service"

@Module({
	imports: [DoconchainModule],
	controllers: [DoconchainInviteController],
	providers: [DoconchainInviteService],
	exports: [DoconchainInviteService],
})
export class DoconchainInviteModule {}
